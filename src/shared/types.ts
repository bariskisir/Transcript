import type {
  ACCENT_COLORS,
  APP_LOCALES,
  AUDIO_SOURCES,
  LOG_LEVELS,
  NAVBAR_POSITIONS,
  SESSION_FORMATS,
  THEME_MODES,
  TIME_FORMATS,
  TRAY_ICON_PRESETS,
} from './constants'
import type { DeepgramSpeechModel } from './deepgram'
import type {
  LocalEngineStateEvent,
  LocalModelInfo,
  LocalModelOperationEvent,
} from './localTranscription'
import type { OpenRouterSpeechModel } from './openrouter'
import type {
  RemoteTranscriptionProvider,
  TranscriptionProvider,
  TranscriptionProviderSettings,
  TranscriptionProviderSettingsPatch,
} from './transcription'
import type { TranslationProvider, TranslationTargetLanguage } from './translation'

export type AudioSource = (typeof AUDIO_SOURCES)[number]
export type AppLocale = (typeof APP_LOCALES)[number]
export type ThemeMode = (typeof THEME_MODES)[number]
export type AccentColor = (typeof ACCENT_COLORS)[number]
export type ResolvedTheme = Exclude<ThemeMode, 'system'>
export type NavbarPosition = (typeof NAVBAR_POSITIONS)[number]
export type TimeFormat = (typeof TIME_FORMATS)[number]
export type TrayIconPreset = (typeof TRAY_ICON_PRESETS)[number]
export type SessionFormat = (typeof SESSION_FORMATS)[number]
export type LogLevel = (typeof LOG_LEVELS)[number]
export type DesktopPlatform = 'win32' | 'darwin' | 'linux'

export interface ApiBalance {
  amount: number
  units: string
}

export interface AppSettings {
  settingsRevision: 4
  uiLanguage: AppLocale
  theme: ThemeMode
  accentColor: AccentColor
  navbarPosition: NavbarPosition
  pageZoom: number
  timeFormat: TimeFormat
  transcriptionProvider: TranscriptionProvider
  transcriptionProviderSettings: TranscriptionProviderSettings
  translationProvider: TranslationProvider
  translationEnabled: boolean
  translationTargetLanguage: TranslationTargetLanguage
  microphoneDeviceId: string
  microphoneEnabled: boolean
  speakerDeviceId: string
  speakerEnabled: boolean
  alwaysOnTop: boolean
  contentProtection: boolean
  windowOpacity: number
  trayIcon: TrayIconPreset
  showTaskbar: boolean
  showTrayIcon: boolean
  minimizeToTrayOnClose: boolean
  startMinimized: boolean
  autoUpdate: boolean
  unattendedUpdates: boolean
  logLevel: LogLevel
  telemetryEnabled: boolean
}

export type AppSettingsPatch = {
  [Key in keyof Omit<AppSettings, 'settingsRevision' | 'transcriptionProviderSettings'>]?:
    AppSettings[Key] | undefined
} & {
  transcriptionProviderSettings?: TranscriptionProviderSettingsPatch | undefined
}

export interface TranscriptSegment {
  id: string
  source: AudioSource
  text: string
  confidence: number
  createdAt: string
  offsetMs: number
}

export interface TranslationSegment {
  id: string
  provider: TranslationProvider
  sourceText: string
  text: string
  sourceLanguage: string
  targetLanguage: TranslationTargetLanguage
  sourceSegmentIds: string[]
  sourceStartIndex: number
  sourceEndIndex: number
  createdAt: string
}

export interface SessionDocument {
  id: string
  title: string
  isDefaultTitle: boolean
  language: string
  createdAt: string
  updatedAt: string
  durationMs: number
  segments: TranscriptSegment[]
  translations: TranslationSegment[]
}

export interface SessionSummary {
  id: string
  title: string
  isDefaultTitle: boolean
  language: string
  createdAt: string
  updatedAt: string
  durationMs: number
  segmentCount: number
  preview: string
}

export interface SidebarState {
  open: boolean
  compact: boolean
  width?: number | undefined
}

export interface BootstrapPayload {
  settings: AppSettings
  sessions: SessionSummary[]
  currentSession: SessionDocument
  hasApiKeys: Record<RemoteTranscriptionProvider, boolean>
  environmentApiKeys: Record<string, string>
  deepgramModels: DeepgramSpeechModel[]
  openRouterModels: OpenRouterSpeechModel[]
  localModels: LocalModelInfo[]
  localEngineState: LocalEngineStateEvent
  sidebar: SidebarState | null
  platform: DesktopPlatform
  version: string
}

export interface StartSessionRequest {
  settings: AppSettings
  sessionId?: string
  title?: string
}

export interface StartSessionResult {
  session: SessionDocument
  activeSources: AudioSource[]
}

export interface DeleteSessionResult {
  deleted: boolean
  replacement?: SessionDocument
}

export interface SessionStateEvent {
  state: 'idle' | 'connecting' | 'recording' | 'stopping'
  sessionId?: string
  startedAt?: string
}

export interface TranscriptResultEvent {
  source: AudioSource
  text: string
  isFinal: boolean
  speechFinal: boolean
  confidence: number
  segment?: TranscriptSegment
}

export interface TranslationResultEvent {
  sessionId: string
  translation: TranslationSegment
}

export interface AppErrorEvent {
  source?: AudioSource
  context?: 'transcription' | 'translation'
  message: string
  recoverable: boolean
}

export interface RendererLogEntry {
  level: LogLevel
  module: string
  message: string
  details?: string
}

export interface UpdateStateEvent {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
  version?: string
  percent?: number
  releaseNotes?: string
  message?: string
  pageUrl?: string
}

export type {
  DeepgramSpeechModel,
  LocalEngineStateEvent,
  LocalModelInfo,
  LocalModelOperationEvent,
  OpenRouterSpeechModel,
  RemoteTranscriptionProvider,
  TranscriptionProvider,
  TranscriptionProviderSettings,
  TranscriptionProviderSettingsPatch,
}
