import type { DeepgramSpeechModel } from './deepgram'
import type {
  LocalEngineStateEvent,
  LocalModelInfo,
  LocalModelOperationEvent,
} from './localTranscription'
import type { OpenRouterSpeechModel } from './openrouter'
import type { RemoteTranscriptionProvider } from './transcription'
import type { TranslationProvider, TranslationTargetLanguage } from './translation'
import type {
  ApiBalance,
  AppErrorEvent,
  AppSettings,
  AppSettingsPatch,
  AudioSource,
  BootstrapPayload,
  DeleteSessionResult,
  RendererLogEntry,
  ResolvedTheme,
  SessionDocument,
  SessionFormat,
  SessionStateEvent,
  SessionSummary,
  SidebarState,
  StartSessionRequest,
  StartSessionResult,
  TranscriptResultEvent,
  TranslationResultEvent,
  UpdateStateEvent,
} from './types'

export enum IpcChannel {
  AppBootstrap = 'app:bootstrap',
  SettingsSave = 'settings:save',
  CredentialsSave = 'credentials:save',
  CredentialsGet = 'credentials:get',
  CredentialsDelete = 'credentials:delete',
  CredentialsBalance = 'credentials:balance',
  DeepgramModels = 'deepgram:models',
  OpenRouterModels = 'openrouter:models',
  LocalModels = 'local:models',
  LocalModelsRescan = 'local:models-rescan',
  LocalModelDownload = 'local:model-download',
  LocalModelDownloadCancel = 'local:model-download-cancel',
  LocalModelDelete = 'local:model-delete',
  LocalModelSelect = 'local:model-select',
  LocalModelEject = 'local:model-eject',
  LocalModelsOpenDirectory = 'local:models-open-directory',
  SessionStart = 'session:start',
  SessionStop = 'session:stop',
  SessionTranslate = 'session:translate',
  AudioChunk = 'audio:chunk',
  SessionGet = 'session:get',
  SessionCreate = 'session:create',
  SessionRename = 'session:rename',
  SessionDelete = 'session:delete',
  SessionDeleteAll = 'session:delete-all',
  SessionExport = 'session:export',
  WindowAlwaysOnTop = 'window:always-on-top',
  WindowSetOpacity = 'window:set-opacity',
  WindowGetOpacity = 'window:get-opacity',
  WindowMinimize = 'window:minimize',
  WindowToggleMaximize = 'window:toggle-maximize',
  WindowClose = 'window:close',
  WindowIsMaximized = 'window:is-maximized',
  WindowSidebarStateSet = 'window:sidebar-state-set',
  ThemeSet = 'theme:set',
  ShellOpenExternal = 'shell:open-external',
  LogsOpenDirectory = 'logs:open-directory',
  LogWrite = 'logs:write',
  UpdatesCheck = 'updates:check',
  UpdatesInstall = 'updates:install',
  SessionState = 'event:session-state',
  TranscriptResult = 'event:transcript-result',
  TranslationResult = 'event:translation-result',
  AppError = 'event:error',
  UpdateState = 'event:update-state',
  LocalModelOperation = 'event:local-model-operation',
  LocalEngineState = 'event:local-engine-state',
  LocalModelsChanged = 'event:local-models-changed',
  WindowMaximizedChanged = 'event:window-maximized-changed',
  SettingsOpenRequested = 'event:settings-open-requested',
}

export interface TranscriptApi {
  bootstrap(): Promise<BootstrapPayload>
  saveSettings(patch: AppSettingsPatch): Promise<AppSettings>
  saveApiKey(provider: RemoteTranscriptionProvider, apiKey: string): Promise<ApiBalance[]>
  getApiKey(provider: RemoteTranscriptionProvider): Promise<string | null>
  deleteApiKey(provider: RemoteTranscriptionProvider): Promise<void>
  getApiBalance(provider: RemoteTranscriptionProvider): Promise<ApiBalance[]>
  getDeepgramModels(): Promise<DeepgramSpeechModel[]>
  getOpenRouterModels(): Promise<OpenRouterSpeechModel[]>
  getLocalModels(): Promise<LocalModelInfo[]>
  rescanLocalModels(): Promise<LocalModelInfo[]>
  downloadLocalModel(modelId: string): Promise<void>
  cancelLocalModelDownload(modelId: string): Promise<void>
  deleteLocalModel(modelId: string): Promise<AppSettings>
  selectLocalModel(modelId: string): Promise<AppSettings>
  ejectLocalModel(): Promise<AppSettings>
  openLocalModelsDirectory(): Promise<void>
  startSession(request: StartSessionRequest): Promise<StartSessionResult>
  stopSession(): Promise<SessionDocument | null>
  sendAudio(source: AudioSource, samples: ArrayBuffer): void
  createSession(language: string): Promise<SessionDocument>
  getSession(id: string): Promise<SessionDocument>
  renameSession(id: string, title: string): Promise<SessionDocument>
  deleteSession(id: string): Promise<DeleteSessionResult>
  deleteAllSessions(language: string): Promise<SessionSummary[]>
  translateSession(
    id: string,
    enabled: boolean,
    provider: TranslationProvider,
    targetLanguage: TranslationTargetLanguage,
  ): Promise<void>
  exportSession(
    id: string,
    format: SessionFormat,
    dialogTitle: string,
    includeTranslation: boolean,
    provider: TranslationProvider,
    targetLanguage: TranslationTargetLanguage,
  ): Promise<boolean>
  setAlwaysOnTop(enabled: boolean): Promise<void>
  setWindowOpacity(opacity: number): Promise<number>
  getWindowOpacity(): Promise<number>
  minimizeWindow(): Promise<void>
  toggleMaximizeWindow(): Promise<boolean>
  closeWindow(): Promise<void>
  isWindowMaximized(): Promise<boolean>
  setSidebarState(state: SidebarState): Promise<void>
  setTheme(theme: ResolvedTheme): Promise<void>
  openExternal(url: string): Promise<void>
  openLogsDirectory(): Promise<void>
  writeLog(entry: RendererLogEntry): void
  checkForUpdates(): Promise<void>
  installUpdate(): Promise<void>
  onSessionState(listener: (event: SessionStateEvent) => void): () => void
  onTranscriptResult(listener: (event: TranscriptResultEvent) => void): () => void
  onTranslationResult(listener: (event: TranslationResultEvent) => void): () => void
  onError(listener: (event: AppErrorEvent) => void): () => void
  onUpdateState(listener: (event: UpdateStateEvent) => void): () => void
  onLocalModelOperation(listener: (event: LocalModelOperationEvent) => void): () => void
  onLocalEngineState(listener: (event: LocalEngineStateEvent) => void): () => void
  onLocalModelsChanged(listener: (models: LocalModelInfo[]) => void): () => void
  onWindowMaximizedChange(listener: (maximized: boolean) => void): () => void
  onSettingsOpenRequested(listener: () => void): () => void
}
