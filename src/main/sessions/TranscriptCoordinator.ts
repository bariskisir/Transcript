import { randomUUID } from 'node:crypto'
import {
  getActiveTranscriptionLanguage,
  type RemoteTranscriptionProvider,
  type TranscriptionProvider,
} from '@shared/transcription'
import type { TranslationProvider, TranslationTargetLanguage } from '@shared/translation'
import type {
  AppErrorEvent,
  AppSettings,
  AudioSource,
  SessionDocument,
  SessionStateEvent,
  StartSessionRequest,
  StartSessionResult,
  TranscriptResultEvent,
  TranscriptSegment,
  TranslationResultEvent,
  TranslationSegment,
} from '@shared/types'
import type { CredentialStore } from '../credentials/CredentialStore'
import type { AppLogger } from '../logging/Logger'
import type { SessionStore } from '../sessions/SessionStore'
import type TranslationProviderService from '../services/TranslationProviderService'
import {
  findCompletedTranscriptSentences,
  type CompletedTranscriptSentence,
} from '../services/TranscriptSentenceMatcher'
import type { TranscriptionRegistry } from '../transcription/TranscriptionRegistry'

const PERSISTENCE_BATCH_MS = 250

class SessionStartCancelledError extends Error {
  public constructor() {
    super('Recording start was cancelled.')
    this.name = 'SessionStartCancelledError'
  }
}

export interface TranscriptCoordinatorEvents {
  onState: (event: SessionStateEvent) => void
  onResult: (event: TranscriptResultEvent) => void
  onTranslation: (event: TranslationResultEvent) => void
  onError: (event: AppErrorEvent) => void
}

interface ActiveSession {
  sessionId: string
  startedAt: number
  baseDurationMs: number
  sources: AudioSource[]
  settings: AppSettings
  provider: TranscriptionProvider
  language: string
  stopping: boolean
  transcriptQueue: Promise<void>
}

export class TranscriptCoordinator {
  private activeSession: ActiveSession | null = null
  private startPromise: Promise<StartSessionResult> | null = null
  private startCancelled = false
  private startingSessionId: string | null = null
  private stopPromise: Promise<SessionDocument | null> | null = null
  private persistenceQueue: Promise<void> = Promise.resolve()
  private pendingSegments: TranscriptSegment[] = []
  private persistenceTimer: NodeJS.Timeout | null = null
  private sessionSegments: TranscriptSegment[] = []
  private translationProvider: TranslationProvider = 'google'
  private translationEnabled = false
  private translationTarget: TranslationTargetLanguage = 'tr'
  private readonly translationCoverage = new Map<string, number>()
  private readonly queuedTranslationKeys = new Set<string>()
  private readonly translationQueues = new Map<string, Promise<void>>()
  private sourceToggleQueue: Promise<void> = Promise.resolve()

  public constructor(
    private readonly sessionStore: SessionStore,
    private readonly credentials: CredentialStore,
    private readonly transcription: TranscriptionRegistry,
    private readonly translator: TranslationProviderService,
    private readonly events: TranscriptCoordinatorEvents,
    private readonly logger: AppLogger,
  ) {}

  public isRecording(): boolean {
    return this.activeSession !== null
  }

  public async start(request: StartSessionRequest): Promise<StartSessionResult> {
    if (this.stopPromise) await this.stopPromise
    if (this.startPromise || this.activeSession) {
      throw new Error('A recording session is already active.')
    }
    this.startCancelled = false
    const startPromise = this.startInternal(request)
    this.startPromise = startPromise
    try {
      return await startPromise
    } finally {
      if (this.startPromise === startPromise) this.startPromise = null
    }
  }

  private async startInternal(request: StartSessionRequest): Promise<StartSessionResult> {
    try {
      const sources = this.resolveSources(request)
      const provider = request.settings.transcriptionProvider
      const providerSettings = request.settings.transcriptionProviderSettings[provider]
      const language =
        getActiveTranscriptionLanguage(providerSettings) || request.settings.uiLanguage
      const apiKey =
        provider === 'local'
          ? null
          : await this.credentials.getApiKey(provider as RemoteTranscriptionProvider)
      this.throwIfStartCancelled()
      if (provider !== 'local' && !apiKey) {
        const name = provider === 'deepgram' ? 'Deepgram' : 'OpenRouter'
        throw new Error(`Save a valid ${name} API key before recording.`)
      }

      let session = request.sessionId
        ? await this.sessionStore.getSession(request.sessionId)
        : await this.sessionStore.createSession(language, request.title)
      if (session.language !== language) {
        session = await this.sessionStore.updateSessionLanguage(session.id, language)
      }
      this.startingSessionId = session.id
      this.throwIfStartCancelled()
      this.events.onState({ state: 'connecting', sessionId: session.id })

      const active: ActiveSession = {
        sessionId: session.id,
        startedAt: Date.now(),
        baseDurationMs: session.durationMs,
        sources,
        settings: request.settings,
        provider,
        language,
        stopping: false,
        transcriptQueue: Promise.resolve(),
      }

      const onResult = (event: TranscriptResultEvent): void => {
        if (!event.isFinal) {
          if (this.activeSession === active) this.events.onResult(event)
          return
        }
        active.transcriptQueue = active.transcriptQueue
          .then(() => this.handleTranscriptionResult(active, event))
          .catch((error: unknown) => {
            const message = error instanceof Error ? error.message : String(error)
            this.logger.error(
              'TranscriptCoordinator',
              'Transcription result could not be stored.',
              error,
            )
            this.events.onError({
              source: event.source,
              context: 'transcription',
              message,
              recoverable: true,
            })
          })
      }
      const onError = (source: AudioSource, message: string): void => {
        this.logger.error('TranscriptCoordinator', 'A transcription source reported an error.', {
          source,
          message,
        })
        this.events.onError({ source, context: 'transcription', message, recoverable: true })
      }

      try {
        await this.transcription.get(provider).start({
          sources,
          apiKey,
          settings: request.settings,
          language,
          onResult,
          onError,
        })
      } catch (error) {
        await this.transcription
          .get(provider)
          .stop()
          .catch(() => undefined)
        throw error
      }
      this.throwIfStartCancelled()

      this.activeSession = active
      this.startingSessionId = null
      this.persistenceQueue = Promise.resolve()
      this.pendingSegments = []
      this.clearPersistenceTimer()
      this.sessionSegments = [...session.segments]
      this.translationProvider = request.settings.translationProvider
      this.translationEnabled = request.settings.translationEnabled
      this.translationTarget = request.settings.translationTargetLanguage
      this.initializeTranslationCoverage(session)
      this.events.onState({
        state: 'recording',
        sessionId: session.id,
        startedAt: new Date(active.startedAt).toISOString(),
      })
      this.logger.info('TranscriptCoordinator', 'Recording session started.', {
        sessionId: session.id,
        sources,
        transcriptionProvider: provider,
        model:
          provider === 'local'
            ? request.settings.transcriptionProviderSettings.local.modelId
            : provider === 'deepgram'
              ? request.settings.transcriptionProviderSettings.deepgram.model
              : request.settings.transcriptionProviderSettings.openrouter.model,
        language,
        translationProvider: request.settings.translationProvider,
        translationEnabled: request.settings.translationEnabled,
        translationTarget: request.settings.translationTargetLanguage,
      })
      this.schedulePendingTranslations(session.id, true)
      return { session, activeSources: sources }
    } catch (error) {
      await this.transcription
        .get('deepgram')
        .stop()
        .catch(() => undefined)
      await this.transcription
        .get('openrouter')
        .stop()
        .catch(() => undefined)
      await this.transcription
        .get('local')
        .stop()
        .catch(() => undefined)
      const cancelled = error instanceof SessionStartCancelledError || this.startCancelled
      this.resetSessionState()
      this.events.onState({ state: 'idle' })
      if (cancelled) {
        this.logger.info('TranscriptCoordinator', 'Recording session start was cancelled.')
      } else {
        this.logger.error('TranscriptCoordinator', 'Recording session failed to start.', error)
      }
      throw error
    }
  }

  public sendAudio(source: AudioSource, samples: Uint8Array): void {
    const session = this.activeSession
    if (!session || session.stopping) return
    if (!session.sources.includes(source)) return
    this.transcription.get(session.provider).send(source, samples)
  }

  public async setSourceEnabled(source: AudioSource, enabled: boolean): Promise<void> {
    const task = this.sourceToggleQueue.then(() => this.applySourceEnabled(source, enabled))
    this.sourceToggleQueue = task.then(
      () => undefined,
      () => undefined,
    )
    return task
  }

  private async applySourceEnabled(source: AudioSource, enabled: boolean): Promise<void> {
    const session = this.activeSession
    if (!session || session.stopping) return
    if (!enabled) {
      session.sources = session.sources.filter((item) => item !== source)
      session.settings = {
        ...session.settings,
        ...(source === 'microphone' ? { microphoneEnabled: false } : { speakerEnabled: false }),
      }
      await this.transcription.get(session.provider).setSourceEnabled(source, false)
      return
    }
    await this.transcription.get(session.provider).setSourceEnabled(source, true)
    if (!session.sources.includes(source)) session.sources = [...session.sources, source]
    session.settings = {
      ...session.settings,
      ...(source === 'microphone' ? { microphoneEnabled: true } : { speakerEnabled: true }),
    }
  }

  public async applySettings(settings: AppSettings): Promise<void> {
    const session = this.activeSession
    if (!session || session.stopping) return
    const language = getActiveTranscriptionLanguage(
      settings.transcriptionProviderSettings[session.provider],
    )
    session.settings = settings
    if (language && language !== session.language) {
      session.language = language
      await this.sessionStore.updateSessionLanguage(session.sessionId, language).catch((error) => {
        this.logger.warn('TranscriptCoordinator', 'Session language could not be updated.', error)
      })
      try {
        await this.transcription.get(session.provider).updateLanguage(settings, language)
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'The live speech language could not be changed.'
        this.logger.error(
          'TranscriptCoordinator',
          'Live speech language could not be applied.',
          error,
        )
        this.events.onError({ context: 'transcription', message, recoverable: true })
      }
    }
    const translationPairChanged =
      settings.translationProvider !== this.translationProvider ||
      settings.translationTargetLanguage !== this.translationTarget
    this.translationEnabled = settings.translationEnabled
    this.translationProvider = settings.translationProvider
    this.translationTarget = settings.translationTargetLanguage
    if (settings.translationEnabled) {
      this.schedulePendingTranslations(session.sessionId, translationPairChanged)
    }
  }

  public async translateSession(
    sessionId: string,
    enabled: boolean,
    provider: TranslationProvider,
    targetLanguage: TranslationTargetLanguage,
  ): Promise<void> {
    const session = this.activeSession
    if (session?.sessionId === sessionId) {
      this.translationEnabled = enabled
      this.translationProvider = provider
      this.translationTarget = targetLanguage
      if (enabled) this.schedulePendingTranslations(sessionId, true)
      return
    }
    if (!enabled) return
    const sessionDoc = await this.sessionStore.getSession(sessionId)
    this.initializeTranslationCoverage(sessionDoc)
    this.scheduleTranslations(
      sessionDoc.id,
      sessionDoc.segments,
      sessionDoc.language,
      provider,
      targetLanguage,
      true,
    )
  }

  public async stop(): Promise<SessionDocument | null> {
    if (this.stopPromise) return this.stopPromise
    const session = this.activeSession
    if (!session && this.startPromise) {
      this.startCancelled = true
      this.events.onState({
        state: 'stopping',
        ...(this.startingSessionId ? { sessionId: this.startingSessionId } : {}),
      })
      await this.transcription
        .get('deepgram')
        .stop()
        .catch(() => undefined)
      await this.transcription
        .get('openrouter')
        .stop()
        .catch(() => undefined)
      await this.transcription
        .get('local')
        .stop()
        .catch(() => undefined)
      await this.startPromise.catch(() => undefined)
      return null
    }
    if (!session) return null
    const stoppedAt = Date.now()
    session.stopping = true
    this.events.onState({ state: 'stopping', sessionId: session.sessionId })
    this.stopPromise = this.finishStop(session, stoppedAt).finally(() => {
      this.stopPromise = null
    })
    return this.stopPromise
  }

  private async finishStop(session: ActiveSession, stoppedAt: number): Promise<SessionDocument> {
    try {
      await this.transcription.get(session.provider).stop()
      await session.transcriptQueue
      this.flushPendingSegments(session.sessionId)
      this.schedulePendingTranslations(session.sessionId, true)
      await Promise.all([this.persistenceQueue, ...this.translationQueues.values()])
      const document = await this.sessionStore.finishSession(
        session.sessionId,
        session.baseDurationMs + Math.max(0, stoppedAt - session.startedAt),
      )
      this.logger.info('TranscriptCoordinator', 'Recording session stopped.', {
        sessionId: session.sessionId,
        durationMs: document.durationMs,
      })
      return document
    } finally {
      if (this.activeSession === session) this.activeSession = null
      this.resetSessionState()
      this.events.onState({ state: 'idle' })
    }
  }

  private throwIfStartCancelled(): void {
    if (this.startCancelled) throw new SessionStartCancelledError()
  }

  private resetSessionState(): void {
    this.activeSession = null
    this.startingSessionId = null
    this.pendingSegments = []
    this.sessionSegments = []
    this.translationProvider = 'google'
    this.translationEnabled = false
    this.translationTarget = 'tr'
    this.clearPersistenceTimer()
  }

  private resolveSources(request: StartSessionRequest): AudioSource[] {
    const sources: AudioSource[] = []
    if (request.settings.microphoneEnabled) sources.push('microphone')
    if (request.settings.speakerEnabled && process.platform !== 'darwin') sources.push('speaker')
    if (sources.length === 0) throw new Error('Enable at least one available audio source.')
    return sources
  }

  private async handleTranscriptionResult(
    session: ActiveSession,
    event: TranscriptResultEvent,
  ): Promise<void> {
    if (this.activeSession !== session) return
    const text = event.text.trim()
    if (!text) return
    const segment: TranscriptSegment = {
      id: randomUUID(),
      source: event.source,
      text,
      confidence: event.confidence,
      createdAt: new Date().toISOString(),
      offsetMs: session.baseDurationMs + Math.max(0, Date.now() - session.startedAt),
    }
    this.pendingSegments.push(segment)
    this.sessionSegments.push(segment)
    if (!this.persistenceTimer) {
      this.persistenceTimer = setTimeout(() => {
        this.persistenceTimer = null
        this.flushPendingSegments(session.sessionId)
      }, PERSISTENCE_BATCH_MS)
    }
    this.events.onResult({ ...event, text, segment })
    this.schedulePendingTranslations(session.sessionId, false)
  }

  private schedulePendingTranslations(sessionId: string, includeTrailing: boolean): void {
    const session = this.activeSession
    const language = session?.language
    if (!this.translationEnabled || !language) return
    this.scheduleTranslations(
      sessionId,
      this.sessionSegments,
      language,
      this.translationProvider,
      this.translationTarget,
      includeTrailing,
    )
  }

  private scheduleTranslations(
    sessionId: string,
    segments: TranscriptSegment[],
    sourceLanguage: string,
    provider: TranslationProvider,
    targetLanguage: TranslationTargetLanguage,
    includeTrailing: boolean,
  ): void {
    const pairKey = this.translationPairKey(sessionId, provider, targetLanguage)
    const pending = findCompletedTranscriptSentences(segments, {
      startIndex: this.translationCoverage.get(pairKey) ?? 0,
      includeTrailing,
    })

    pending.forEach((sentence) => {
      const translationKey = `${pairKey}\u0000${sentence.endIndex}`
      if (this.queuedTranslationKeys.has(translationKey)) return
      this.queuedTranslationKeys.add(translationKey)
      this.translationCoverage.set(pairKey, sentence.endIndex)
      const queue = (this.translationQueues.get(pairKey) ?? Promise.resolve())
        .then(() =>
          this.translateSentence(sessionId, sentence, provider, sourceLanguage, targetLanguage),
        )
        .finally(() => this.queuedTranslationKeys.delete(translationKey))
      this.translationQueues.set(pairKey, queue)
      void queue.then(() => {
        if (this.translationQueues.get(pairKey) === queue) this.translationQueues.delete(pairKey)
      })
    })
  }

  private initializeTranslationCoverage(session: SessionDocument): void {
    session.translations.forEach((translation) => {
      const pairKey = this.translationPairKey(
        session.id,
        translation.provider,
        translation.targetLanguage,
      )
      this.translationCoverage.set(
        pairKey,
        Math.max(this.translationCoverage.get(pairKey) ?? 0, translation.sourceEndIndex),
      )
    })
  }

  private async translateSentence(
    sessionId: string,
    sentence: CompletedTranscriptSentence,
    provider: TranslationProvider,
    sourceLanguage: string,
    targetLanguage: TranslationTargetLanguage,
  ): Promise<void> {
    try {
      const text = await this.translator.translate(
        provider,
        sentence.text,
        sourceLanguage,
        targetLanguage,
      )
      if (!text) return
      const translation: TranslationSegment = {
        id: randomUUID(),
        provider,
        sourceText: sentence.text,
        text,
        sourceLanguage,
        targetLanguage,
        sourceSegmentIds: sentence.sourceSegmentIds,
        sourceStartIndex: sentence.startIndex,
        sourceEndIndex: sentence.endIndex,
        createdAt: new Date().toISOString(),
      }
      await this.sessionStore.appendTranslation(sessionId, translation)
      this.events.onTranslation({ sessionId, translation })
    } catch (error) {
      this.logger.warn(
        'TranscriptCoordinator',
        'A completed sentence could not be translated.',
        error,
      )
      this.events.onError({
        context: 'translation',
        message: 'The latest completed sentence could not be translated.',
        recoverable: true,
      })
    }
  }

  private translationPairKey(
    sessionId: string,
    provider: TranslationProvider,
    targetLanguage: string,
  ): string {
    return `${sessionId}\u0000${provider}\u0000${targetLanguage}`
  }

  private flushPendingSegments(sessionId: string): void {
    this.clearPersistenceTimer()
    const segments = this.pendingSegments.splice(0)
    if (segments.length === 0) return
    this.persistenceQueue = this.persistenceQueue
      .then(() => this.sessionStore.appendSegments(sessionId, segments))
      .catch((error: unknown) => {
        this.logger.error('TranscriptCoordinator', 'Session segment persistence failed.', error)
        this.events.onError({
          message: `The session could not be saved: ${error instanceof Error ? error.message : 'Unknown error'}`,
          recoverable: true,
        })
      })
  }

  private clearPersistenceTimer(): void {
    if (this.persistenceTimer) clearTimeout(this.persistenceTimer)
    this.persistenceTimer = null
  }
}
