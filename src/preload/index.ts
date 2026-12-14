import { IpcChannel, type TranscriptApi } from '@shared/ipc'
import type {
  LocalEngineStateEvent,
  LocalModelInfo,
  LocalModelOperationEvent,
} from '@shared/localTranscription'
import type {
  AppErrorEvent,
  SessionStateEvent,
  TranscriptResultEvent,
  TranslationResultEvent,
  UpdateStateEvent,
} from '@shared/types'
import { contextBridge, type IpcRendererEvent, ipcRenderer } from 'electron'

const subscribe = <T>(channel: IpcChannel, listener: (payload: T) => void): (() => void) => {
  const handler = (_event: IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: TranscriptApi = {
  bootstrap: () => ipcRenderer.invoke(IpcChannel.AppBootstrap),
  saveSettings: (patch) => ipcRenderer.invoke(IpcChannel.SettingsSave, patch),
  saveApiKey: (provider, apiKey) =>
    ipcRenderer.invoke(IpcChannel.CredentialsSave, provider, apiKey),
  getApiKey: (provider) => ipcRenderer.invoke(IpcChannel.CredentialsGet, provider),
  deleteApiKey: (provider) => ipcRenderer.invoke(IpcChannel.CredentialsDelete, provider),
  getApiBalance: (provider) => ipcRenderer.invoke(IpcChannel.CredentialsBalance, provider),
  getDeepgramModels: () => ipcRenderer.invoke(IpcChannel.DeepgramModels),
  getOpenRouterModels: () => ipcRenderer.invoke(IpcChannel.OpenRouterModels),
  getLocalModels: () => ipcRenderer.invoke(IpcChannel.LocalModels),
  rescanLocalModels: () => ipcRenderer.invoke(IpcChannel.LocalModelsRescan),
  downloadLocalModel: (modelId) => ipcRenderer.invoke(IpcChannel.LocalModelDownload, modelId),
  cancelLocalModelDownload: (modelId) =>
    ipcRenderer.invoke(IpcChannel.LocalModelDownloadCancel, modelId),
  deleteLocalModel: (modelId) => ipcRenderer.invoke(IpcChannel.LocalModelDelete, modelId),
  selectLocalModel: (modelId) => ipcRenderer.invoke(IpcChannel.LocalModelSelect, modelId),
  ejectLocalModel: () => ipcRenderer.invoke(IpcChannel.LocalModelEject),
  openLocalModelsDirectory: () => ipcRenderer.invoke(IpcChannel.LocalModelsOpenDirectory),
  startSession: (request) => ipcRenderer.invoke(IpcChannel.SessionStart, request),
  stopSession: () => ipcRenderer.invoke(IpcChannel.SessionStop),
  sendAudio: (source, samples) =>
    ipcRenderer.send(IpcChannel.AudioChunk, { source, samples: new Uint8Array(samples) }),
  createSession: (language) => ipcRenderer.invoke(IpcChannel.SessionCreate, language),
  getSession: (id) => ipcRenderer.invoke(IpcChannel.SessionGet, id),
  renameSession: (id, title) => ipcRenderer.invoke(IpcChannel.SessionRename, { id, title }),
  deleteSession: (id) => ipcRenderer.invoke(IpcChannel.SessionDelete, id),
  deleteAllSessions: (language) => ipcRenderer.invoke(IpcChannel.SessionDeleteAll, language),
  translateSession: (id, enabled, provider, targetLanguage) =>
    ipcRenderer.invoke(IpcChannel.SessionTranslate, id, enabled, provider, targetLanguage),
  exportSession: (id, format, dialogTitle, includeTranslation, provider, targetLanguage) =>
    ipcRenderer.invoke(
      IpcChannel.SessionExport,
      id,
      format,
      dialogTitle,
      includeTranslation,
      provider,
      targetLanguage,
    ),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke(IpcChannel.WindowAlwaysOnTop, enabled),
  setWindowOpacity: (opacity) => ipcRenderer.invoke(IpcChannel.WindowSetOpacity, opacity),
  getWindowOpacity: () => ipcRenderer.invoke(IpcChannel.WindowGetOpacity),
  minimizeWindow: () => ipcRenderer.invoke(IpcChannel.WindowMinimize),
  toggleMaximizeWindow: () => ipcRenderer.invoke(IpcChannel.WindowToggleMaximize),
  closeWindow: () => ipcRenderer.invoke(IpcChannel.WindowClose),
  isWindowMaximized: () => ipcRenderer.invoke(IpcChannel.WindowIsMaximized),
  setSidebarState: (state) => ipcRenderer.invoke(IpcChannel.WindowSidebarStateSet, state),
  setTheme: (theme) => ipcRenderer.invoke(IpcChannel.ThemeSet, theme),
  openExternal: (url) => ipcRenderer.invoke(IpcChannel.ShellOpenExternal, url),
  openLogsDirectory: () => ipcRenderer.invoke(IpcChannel.LogsOpenDirectory),
  writeLog: (entry) => ipcRenderer.send(IpcChannel.LogWrite, entry),
  checkForUpdates: () => ipcRenderer.invoke(IpcChannel.UpdatesCheck),
  installUpdate: () => ipcRenderer.invoke(IpcChannel.UpdatesInstall),
  onSessionState: (listener) => subscribe<SessionStateEvent>(IpcChannel.SessionState, listener),
  onTranscriptResult: (listener) =>
    subscribe<TranscriptResultEvent>(IpcChannel.TranscriptResult, listener),
  onTranslationResult: (listener) =>
    subscribe<TranslationResultEvent>(IpcChannel.TranslationResult, listener),
  onError: (listener) => subscribe<AppErrorEvent>(IpcChannel.AppError, listener),
  onUpdateState: (listener) => subscribe<UpdateStateEvent>(IpcChannel.UpdateState, listener),
  onLocalModelOperation: (listener) =>
    subscribe<LocalModelOperationEvent>(IpcChannel.LocalModelOperation, listener),
  onLocalEngineState: (listener) =>
    subscribe<LocalEngineStateEvent>(IpcChannel.LocalEngineState, listener),
  onLocalModelsChanged: (listener) =>
    subscribe<LocalModelInfo[]>(IpcChannel.LocalModelsChanged, listener),
  onWindowMaximizedChange: (listener) =>
    subscribe<boolean>(IpcChannel.WindowMaximizedChanged, listener),
  onSettingsOpenRequested: (listener) =>
    subscribe<void>(IpcChannel.SettingsOpenRequested, listener),
}

contextBridge.exposeInMainWorld('app', api)
