import { SIDEBAR_WIDTH_LIMITS } from '@shared/constants'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import type { DeepgramSpeechModel } from '@shared/deepgram'
import type {
  LocalEngineStateEvent,
  LocalModelInfo,
  LocalModelOperationEvent,
} from '@shared/localTranscription'
import type { OpenRouterSpeechModel } from '@shared/openrouter'
import type { RemoteTranscriptionProvider } from '@shared/transcription'
import type {
  ApiBalance,
  AppSettings,
  BootstrapPayload,
  DesktopPlatform,
  SessionDocument,
  SessionStateEvent,
  SessionSummary,
  TranscriptResultEvent,
  TranslationResultEvent,
  UpdateStateEvent,
} from '@shared/types'

export type AppPage = 'workspace' | 'settings'
export type SettingsSection =
  | 'general'
  | 'display'
  | 'tray'
  | 'transcription'
  | 'translation'
  | 'updates'
  | 'telemetry'
  | 'logging'
  | 'about'

export interface AppState {
  initialized: boolean
  page: AppPage
  settingsSection: SettingsSection
  settings: AppSettings
  platform: DesktopPlatform
  version: string
  hasApiKeys: Record<RemoteTranscriptionProvider, boolean>
  apiBalances: Record<RemoteTranscriptionProvider, ApiBalance[]>
  deepgramModels: DeepgramSpeechModel[]
  openRouterModels: OpenRouterSpeechModel[]
  localModels: LocalModelInfo[]
  localModelOperations: Record<string, LocalModelOperationEvent>
  localEngineState: LocalEngineStateEvent
  environmentApiKeys: Record<string, string>
  sessions: SessionSummary[]
  currentSession: SessionDocument | null
  session: SessionStateEvent
  interim: { microphone: string; speaker: string }
  levels: { microphone: number; speaker: number }
  update: UpdateStateEvent
  sessionsSidebarOpen: boolean
  sessionsSidebarWidth: number
  settingsSidebarCollapsed: boolean
  compactMode: boolean
}

export const createInitialAppState = (): AppState => ({
  initialized: false,
  page: 'workspace',
  settingsSection: 'general',
  settings: structuredClone(DEFAULT_SETTINGS),
  platform: 'win32',
  version: '0.0.0',
  hasApiKeys: { deepgram: false, openrouter: false },
  apiBalances: { deepgram: [], openrouter: [] },
  deepgramModels: [],
  openRouterModels: [],
  localModels: [],
  localModelOperations: {},
  localEngineState: { state: 'unloaded' },
  environmentApiKeys: {},
  sessions: [],
  currentSession: null,
  session: { state: 'idle' },
  interim: { microphone: '', speaker: '' },
  levels: { microphone: 0, speaker: 0 },
  update: { state: 'idle' },
  sessionsSidebarOpen: false,
  sessionsSidebarWidth: SIDEBAR_WIDTH_LIMITS.default,
  settingsSidebarCollapsed: false,
  compactMode: false,
})

export class AppStore {
  private state: AppState
  private readonly listeners = new Set<() => void>()

  public constructor(initialState: AppState = createInitialAppState()) {
    this.state = initialState
  }

  public getState = (): AppState => this.state

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  public hydrate(payload: BootstrapPayload): void {
    if (this.state.initialized) return
    this.update({
      ...this.state,
      initialized: true,
      settings: payload.settings,
      platform: payload.platform,
      version: payload.version,
      hasApiKeys: payload.hasApiKeys,
      deepgramModels: payload.deepgramModels,
      openRouterModels: payload.openRouterModels,
      localModels: payload.localModels,
      localEngineState: payload.localEngineState,
      environmentApiKeys: payload.environmentApiKeys,
      sessions: payload.sessions,
      currentSession: payload.currentSession,
      sessionsSidebarOpen: payload.sidebar?.open ?? this.state.sessionsSidebarOpen,
      sessionsSidebarWidth:
        payload.sidebar?.width !== undefined
          ? Math.min(
              SIDEBAR_WIDTH_LIMITS.max,
              Math.max(SIDEBAR_WIDTH_LIMITS.min, Math.round(payload.sidebar.width)),
            )
          : this.state.sessionsSidebarWidth,
      compactMode: payload.sidebar?.compact ?? this.state.compactMode,
    })
  }

  public setPage(page: AppPage): void {
    if (this.state.page === page) return
    this.update({
      ...this.state,
      page,
      compactMode: page === 'workspace' ? this.state.compactMode : false,
    })
  }

  public setSettingsSection(section: SettingsSection): void {
    if (this.state.settingsSection === section) return
    this.update({ ...this.state, settingsSection: section })
  }

  public setSettings(settings: AppSettings): void {
    this.update({ ...this.state, settings })
  }

  public setHasApiKey(provider: RemoteTranscriptionProvider, available: boolean): void {
    this.update({
      ...this.state,
      hasApiKeys: { ...this.state.hasApiKeys, [provider]: available },
    })
  }

  public setApiBalance(provider: RemoteTranscriptionProvider, balance: ApiBalance[]): void {
    this.update({
      ...this.state,
      apiBalances: { ...this.state.apiBalances, [provider]: balance },
    })
  }

  public setDeepgramModels(models: DeepgramSpeechModel[]): void {
    this.update({ ...this.state, deepgramModels: models })
  }

  public setOpenRouterModels(models: OpenRouterSpeechModel[]): void {
    this.update({ ...this.state, openRouterModels: models })
  }

  public setLocalModels(models: LocalModelInfo[]): void {
    this.update({ ...this.state, localModels: models })
  }

  public setLocalModelOperation(event: LocalModelOperationEvent): void {
    const next = { ...this.state.localModelOperations }
    if (event.phase === 'ready' || event.phase === 'cancelled') {
      delete next[event.modelId]
    } else {
      next[event.modelId] = event
    }
    this.update({ ...this.state, localModelOperations: next })
  }

  public setLocalEngineState(localEngineState: LocalEngineStateEvent): void {
    this.update({ ...this.state, localEngineState })
  }

  public setSessions(sessions: SessionSummary[]): void {
    this.update({ ...this.state, sessions })
  }

  public addSessionSummary(summary: SessionSummary): void {
    this.update({
      ...this.state,
      sessions: [summary, ...this.state.sessions.filter((item) => item.id !== summary.id)],
    })
  }

  public replaceSessionSummary(summary: SessionSummary): void {
    const index = this.state.sessions.findIndex((item) => item.id === summary.id)
    const next =
      index === -1
        ? [summary, ...this.state.sessions]
        : this.state.sessions.map((item, idx) => (idx === index ? summary : item))
    this.update({ ...this.state, sessions: next })
  }

  public removeSessionSummary(sessionId: string): void {
    this.update({
      ...this.state,
      sessions: this.state.sessions.filter((item) => item.id !== sessionId),
    })
  }

  public setCurrentSession(session: SessionDocument | null): void {
    this.update({
      ...this.state,
      currentSession: session,
      interim: { microphone: '', speaker: '' },
    })
  }

  public replaceCurrentSession(session: SessionDocument): void {
    if (this.state.currentSession?.id !== session.id) return
    this.update({
      ...this.state,
      currentSession: session,
      interim: { microphone: '', speaker: '' },
    })
  }

  public setSessionState(session: SessionStateEvent): void {
    this.update({
      ...this.state,
      session,
      ...(session.state === 'idle'
        ? {
            levels: { microphone: 0, speaker: 0 },
            interim: { microphone: '', speaker: '' },
          }
        : {}),
    })
  }

  public receiveTranscriptResult(event: TranscriptResultEvent): void {
    if (event.isFinal) {
      const nextInterim = { ...this.state.interim, [event.source]: '' }
      const nextSession =
        event.segment && this.state.currentSession
          ? {
              ...this.state.currentSession,
              segments: [...this.state.currentSession.segments, event.segment],
            }
          : this.state.currentSession
      this.update({
        ...this.state,
        interim: nextInterim,
        currentSession: nextSession,
      })
      return
    }
    this.update({
      ...this.state,
      interim: { ...this.state.interim, [event.source]: event.text },
    })
  }

  public receiveTranslationResult(event: TranslationResultEvent): void {
    const session = this.state.currentSession
    if (!session || session.id !== event.sessionId) return
    if (session.translations.some((item) => item.id === event.translation.id)) return
    this.update({
      ...this.state,
      currentSession: {
        ...session,
        translations: [...session.translations, event.translation],
      },
    })
  }

  public setAudioLevel(source: 'microphone' | 'speaker', level: number): void {
    this.update({
      ...this.state,
      levels: { ...this.state.levels, [source]: level },
    })
  }

  public clearSourceLiveState(source: 'microphone' | 'speaker'): void {
    this.update({
      ...this.state,
      levels: { ...this.state.levels, [source]: 0 },
      interim: { ...this.state.interim, [source]: '' },
    })
  }

  public setUpdateState(update: UpdateStateEvent): void {
    this.update({ ...this.state, update })
  }

  public setSessionsSidebarOpen(sessionsSidebarOpen: boolean): void {
    if (this.state.sessionsSidebarOpen === sessionsSidebarOpen) return
    this.update({ ...this.state, sessionsSidebarOpen })
  }

  public setSessionsSidebarWidth(width: number): void {
    const sessionsSidebarWidth = Math.min(
      SIDEBAR_WIDTH_LIMITS.max,
      Math.max(SIDEBAR_WIDTH_LIMITS.min, Math.round(width)),
    )
    if (this.state.sessionsSidebarWidth === sessionsSidebarWidth) return
    this.update({ ...this.state, sessionsSidebarWidth })
  }

  public setSettingsSidebarCollapsed(settingsSidebarCollapsed: boolean): void {
    if (this.state.settingsSidebarCollapsed === settingsSidebarCollapsed) return
    this.update({ ...this.state, settingsSidebarCollapsed })
  }

  public setCompactMode(compactMode: boolean): void {
    if (this.state.compactMode === compactMode) return
    this.update({ ...this.state, compactMode })
  }

  private update(next: AppState): void {
    this.state = next
    for (const listener of this.listeners) listener()
  }
}

export const appStore = new AppStore()
