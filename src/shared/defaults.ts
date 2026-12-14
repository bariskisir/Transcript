import { PAGE_ZOOM_LIMITS, WINDOW_OPACITY_LIMITS } from './constants'
import {
  DEFAULT_DEEPGRAM_TRANSCRIPTION_SETTINGS,
  DEFAULT_LOCAL_TRANSCRIPTION_SETTINGS,
  DEFAULT_OPENROUTER_TRANSCRIPTION_SETTINGS,
} from './transcription'
import type { AppSettings } from './types'

export const DEFAULT_SETTINGS: AppSettings = {
  settingsRevision: 4,
  uiLanguage: 'en',
  theme: 'system',
  accentColor: 'default',
  navbarPosition: 'top',
  pageZoom: PAGE_ZOOM_LIMITS.default,
  timeFormat: '24-hour',
  transcriptionProvider: 'deepgram',
  transcriptionProviderSettings: {
    deepgram: DEFAULT_DEEPGRAM_TRANSCRIPTION_SETTINGS,
    openrouter: DEFAULT_OPENROUTER_TRANSCRIPTION_SETTINGS,
    local: DEFAULT_LOCAL_TRANSCRIPTION_SETTINGS,
  },
  translationProvider: 'google',
  translationEnabled: false,
  translationTargetLanguage: 'tr',
  microphoneDeviceId: 'default',
  microphoneEnabled: true,
  speakerDeviceId: 'default',
  speakerEnabled: true,
  alwaysOnTop: false,
  contentProtection: true,
  windowOpacity: WINDOW_OPACITY_LIMITS.default,
  trayIcon: 'default',
  showTaskbar: true,
  showTrayIcon: false,
  minimizeToTrayOnClose: false,
  startMinimized: false,
  autoUpdate: true,
  unattendedUpdates: false,
  logLevel: 'info',
  telemetryEnabled: true,
}
