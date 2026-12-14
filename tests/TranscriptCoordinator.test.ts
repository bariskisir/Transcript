import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type {
  AppErrorEvent,
  SessionStateEvent,
  TranscriptResultEvent,
  TranslationResultEvent,
} from '@shared/types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CredentialStore } from '../src/main/credentials/CredentialStore'
import type { AppLogger } from '../src/main/logging/Logger'
import { SessionStore } from '../src/main/sessions/SessionStore'
import { TranscriptCoordinator } from '../src/main/sessions/TranscriptCoordinator'
import { SettingsStore } from '../src/main/settings/SettingsStore'
import type TranslationProviderService from '../src/main/services/TranslationProviderService'
import type {
  TranscriptionEngine,
  TranscriptionStartContext,
} from '../src/main/transcription/core/TranscriptionEngine'
import { TranscriptionRegistry } from '../src/main/transcription/TranscriptionRegistry'

const tempDirs: string[] = []

const createTempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'transcript-coord-'))
  tempDirs.push(dir)
  return dir
}

const noopLogger: AppLogger = {
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) await rm(dir, { recursive: true, force: true })
  }
})

const createEngine = (
  capturedContext: { current: TranscriptionStartContext | null },
  sendSpy = vi.fn(),
): TranscriptionEngine => ({
  start: vi.fn(async (context) => {
    capturedContext.current = context
  }),
  send: sendSpy,
  setSourceEnabled: vi.fn().mockResolvedValue(undefined),
  updateLanguage: vi.fn().mockResolvedValue(undefined),
  stop: vi.fn().mockResolvedValue(undefined),
})

describe('TranscriptCoordinator', () => {
  it('streams transcripts, translates completed sentences, and switches live language', async () => {
    const dir = await createTempDir()
    const settingsStore = new SettingsStore(dir)
    const sessionStore = new SessionStore(dir)
    await Promise.all([settingsStore.initialize(), sessionStore.initialize()])

    const initialSettings = await settingsStore.updateSettings({
      transcriptionProvider: 'deepgram',
      translationEnabled: true,
      translationProvider: 'bing',
      translationTargetLanguage: 'de',
      transcriptionProviderSettings: { deepgram: { language: 'en' } },
    })

    const capturedContext = { current: null as TranscriptionStartContext | null }
    const sendSpy = vi.fn()
    const engine = createEngine(capturedContext, sendSpy)
    const translateSpy = vi.fn().mockResolvedValue('Hallo Welt.')
    const credentials = {
      getApiKey: vi.fn().mockResolvedValue('dg-test-key-1234567890123456'),
    } as unknown as CredentialStore

    const states: SessionStateEvent[] = []
    const results: TranscriptResultEvent[] = []
    const translations: TranslationResultEvent[] = []
    const errors: AppErrorEvent[] = []

    const coordinator = new TranscriptCoordinator(
      sessionStore,
      credentials,
      new TranscriptionRegistry({ deepgram: engine, openrouter: engine, local: engine }),
      { translate: translateSpy } as unknown as TranslationProviderService,
      {
        onState: (event) => states.push(event),
        onResult: (event) => results.push(event),
        onTranslation: (event) => translations.push(event),
        onError: (event) => errors.push(event),
      },
      noopLogger,
    )

    const started = await coordinator.start({ settings: initialSettings })
    expect(coordinator.isRecording()).toBe(true)
    expect(states.map((state) => state.state)).toEqual(['connecting', 'recording'])
    expect(capturedContext.current?.apiKey).toBe('dg-test-key-1234567890123456')
    expect(capturedContext.current?.sources).toEqual(['microphone', 'speaker'])

    capturedContext.current?.onResult({
      source: 'speaker',
      text: 'Hello world.',
      isFinal: true,
      speechFinal: true,
      confidence: 0.99,
    })

    const switched = await settingsStore.updateSettings({
      transcriptionProviderSettings: { deepgram: { language: 'tr' } },
    })
    await coordinator.applySettings(switched)
    expect(engine.updateLanguage).toHaveBeenCalledWith(switched, 'tr')

    await coordinator.setSourceEnabled('microphone', false)
    expect(engine.setSourceEnabled).toHaveBeenCalledWith('microphone', false)
    coordinator.sendAudio('microphone', new Uint8Array([1, 2, 3, 4]))
    expect(sendSpy).not.toHaveBeenCalled()

    await coordinator.setSourceEnabled('microphone', true)
    expect(engine.setSourceEnabled).toHaveBeenCalledWith('microphone', true)
    coordinator.sendAudio('microphone', new Uint8Array([5, 6, 7, 8]))
    expect(sendSpy).toHaveBeenCalledTimes(1)

    const stopped = await coordinator.stop()
    expect(coordinator.isRecording()).toBe(false)
    expect(stopped?.id).toBe(started.session.id)
    expect(stopped?.segments).toHaveLength(1)
    expect(stopped?.translations).toHaveLength(1)
    expect(stopped?.language).toBe('tr')
    expect(results).toHaveLength(1)
    expect(results[0]?.segment?.text).toBe('Hello world.')
    expect(translations).toHaveLength(1)
    expect(translations[0]?.translation.provider).toBe('bing')
    expect(translations[0]?.translation.targetLanguage).toBe('de')
    expect(translateSpy).toHaveBeenCalledWith('bing', 'Hello world.', 'en', 'de')
    expect(errors).toEqual([])
  })

  it('rejects recording start without a provider key and resets to idle', async () => {
    const dir = await createTempDir()
    const settingsStore = new SettingsStore(dir)
    const sessionStore = new SessionStore(dir)
    await Promise.all([settingsStore.initialize(), sessionStore.initialize()])
    const settings = await settingsStore.loadSettings()

    const capturedContext = { current: null as TranscriptionStartContext | null }
    const engine = createEngine(capturedContext)
    const states: SessionStateEvent[] = []
    const coordinator = new TranscriptCoordinator(
      sessionStore,
      { getApiKey: vi.fn().mockResolvedValue(null) } as unknown as CredentialStore,
      new TranscriptionRegistry({ deepgram: engine, openrouter: engine, local: engine }),
      { translate: vi.fn() } as unknown as TranslationProviderService,
      {
        onState: (event) => states.push(event),
        onResult: () => undefined,
        onTranslation: () => undefined,
        onError: () => undefined,
      },
      noopLogger,
    )

    await expect(coordinator.start({ settings })).rejects.toThrow(/API key/i)
    expect(engine.start).not.toHaveBeenCalled()
    expect(coordinator.isRecording()).toBe(false)
    expect(states.at(-1)?.state).toBe('idle')
  })
})
