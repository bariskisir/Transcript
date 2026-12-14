import {
  ACCENT_COLORS,
  APP_LOCALES,
  LOG_LEVELS,
  NAVBAR_POSITIONS,
  PAGE_ZOOM_LIMITS,
  THEME_MODES,
  TIME_FORMATS,
  TRAY_ICON_PRESETS,
  WINDOW_OPACITY_LIMITS,
} from '@shared/constants'
import {
  canonicalizeDeepgramModel,
  DEEPGRAM_DIARIZATION_MODES,
  DEEPGRAM_REDACTION_MODES,
} from '@shared/deepgram'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import {
  DEFAULT_DEEPGRAM_TRANSCRIPTION_SETTINGS,
  DEFAULT_LOCAL_TRANSCRIPTION_SETTINGS,
  DEFAULT_OPENROUTER_TRANSCRIPTION_SETTINGS,
  REST_TRANSCRIPTION_SPEEDS,
  TRANSCRIPTION_PROVIDERS,
} from '@shared/transcription'
import { TRANSLATION_PROVIDERS, TRANSLATION_TARGET_LANGUAGES } from '@shared/translation'
import type { AppSettings } from '@shared/types'
import { z } from 'zod'

const deepgramSettingsFieldsSchema = z.object({
  language: z.string().min(1).max(24),
  model: z.string().trim().min(1).max(200),
  modelVersion: z.string().trim().min(1).max(80),
  punctuate: z.boolean(),
  smartFormat: z.boolean(),
  numerals: z.boolean(),
  profanityFilter: z.boolean(),
  diarization: z.enum(DEEPGRAM_DIARIZATION_MODES),
  redaction: z.enum(DEEPGRAM_REDACTION_MODES),
  endpointingMs: z.number().int().min(10).max(5_000),
  utteranceEndEnabled: z.boolean(),
  utteranceEndMs: z.number().int().min(1_000).max(5_000),
  vocabulary: z.array(z.string().trim().min(1).max(120)).max(100),
  mipOptOut: z.boolean(),
})

const openRouterSettingsFieldsSchema = z.object({
  model: z.string().trim().min(1).max(200),
  language: z.string().regex(/^(?:|[a-z]{2})$/),
  speed: z.enum(REST_TRANSCRIPTION_SPEEDS),
})

const localSettingsFieldsSchema = z.object({
  modelId: z.string().trim().max(512),
  language: z.string().trim().min(1).max(24),
})

const transcriptionProviderSettingsSchema = z
  .object({
    deepgram: deepgramSettingsFieldsSchema,
    openrouter: openRouterSettingsFieldsSchema,
    local: localSettingsFieldsSchema,
  })
  .strict()

const settingsFieldsSchema = z.object({
  settingsRevision: z.literal(4),
  uiLanguage: z.enum(APP_LOCALES),
  theme: z.enum(THEME_MODES),
  accentColor: z.enum(ACCENT_COLORS),
  navbarPosition: z.enum(NAVBAR_POSITIONS),
  pageZoom: z.number().min(PAGE_ZOOM_LIMITS.min).max(PAGE_ZOOM_LIMITS.max),
  timeFormat: z.enum(TIME_FORMATS),
  transcriptionProvider: z.enum(TRANSCRIPTION_PROVIDERS),
  transcriptionProviderSettings: transcriptionProviderSettingsSchema,
  translationProvider: z.enum(TRANSLATION_PROVIDERS),
  translationEnabled: z.boolean(),
  translationTargetLanguage: z.enum(TRANSLATION_TARGET_LANGUAGES),
  microphoneDeviceId: z.string().max(512),
  microphoneEnabled: z.boolean(),
  speakerDeviceId: z.string().max(512),
  speakerEnabled: z.boolean(),
  alwaysOnTop: z.boolean(),
  contentProtection: z.boolean(),
  windowOpacity: z.number().min(WINDOW_OPACITY_LIMITS.min).max(WINDOW_OPACITY_LIMITS.max),
  trayIcon: z.enum(TRAY_ICON_PRESETS),
  showTaskbar: z.boolean(),
  showTrayIcon: z.boolean(),
  minimizeToTrayOnClose: z.boolean(),
  startMinimized: z.boolean(),
  autoUpdate: z.boolean(),
  unattendedUpdates: z.boolean(),
  logLevel: z.enum(LOG_LEVELS),
  telemetryEnabled: z.boolean(),
})

export const settingsSchema = settingsFieldsSchema.superRefine((settings, context) => {
  if (settings.minimizeToTrayOnClose && !settings.showTrayIcon) {
    context.addIssue({
      code: 'custom',
      path: ['minimizeToTrayOnClose'],
      message: 'Minimize to tray requires the tray icon to be enabled.',
    })
  }
  if (settings.startMinimized && !settings.showTrayIcon) {
    context.addIssue({
      code: 'custom',
      path: ['startMinimized'],
      message: 'Starting minimized requires the tray icon to be enabled.',
    })
  }
  if (
    settings.transcriptionProviderSettings.deepgram.redaction !== 'none' &&
    !settings.transcriptionProviderSettings.deepgram.language.startsWith('en')
  ) {
    context.addIssue({
      code: 'custom',
      path: ['transcriptionProviderSettings', 'deepgram', 'redaction'],
      message: 'Deepgram streaming redaction is available for English audio only.',
    })
  }
})

const deepgramSettingsPatchSchema = deepgramSettingsFieldsSchema
  .partial()
  .strict()
  .refine(
    (patch) => Object.keys(patch).length > 0,
    'At least one Deepgram setting must be provided.',
  )

const openRouterSettingsPatchSchema = openRouterSettingsFieldsSchema
  .partial()
  .strict()
  .refine(
    (patch) => Object.keys(patch).length > 0,
    'At least one OpenRouter setting must be provided.',
  )

const localSettingsPatchSchema = localSettingsFieldsSchema
  .partial()
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, 'At least one Local setting must be provided.')

const transcriptionProviderSettingsPatchSchema = z
  .object({
    deepgram: deepgramSettingsPatchSchema.optional(),
    openrouter: openRouterSettingsPatchSchema.optional(),
    local: localSettingsPatchSchema.optional(),
  })
  .strict()
  .refine(
    (patch) => Object.keys(patch).length > 0,
    'At least one provider setting must be provided.',
  )

export const settingsPatchSchema = settingsFieldsSchema
  .omit({ settingsRevision: true, transcriptionProviderSettings: true })
  .partial()
  .extend({
    transcriptionProviderSettings: transcriptionProviderSettingsPatchSchema.optional(),
  })
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, 'At least one setting must be provided.')

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const SUPPORTED_SETTINGS_REVISIONS = new Set([1, 2, 3, 4, 5, 6])

export const parsePersistedSettings = (input: unknown): AppSettings => {
  const persisted = asRecord(input)
  if (!persisted) return structuredClone(DEFAULT_SETTINGS)
  if (
    persisted.settingsRevision !== undefined &&
    (typeof persisted.settingsRevision !== 'number' ||
      !SUPPORTED_SETTINGS_REVISIONS.has(persisted.settingsRevision))
  ) {
    return structuredClone(DEFAULT_SETTINGS)
  }

  const providerSettings = asRecord(persisted.transcriptionProviderSettings)
  if (
    persisted.transcriptionProviderSettings !== undefined &&
    (!providerSettings || !asRecord(providerSettings.deepgram))
  ) {
    return structuredClone(DEFAULT_SETTINGS)
  }

  const deepgram = asRecord(providerSettings?.deepgram)
  const openrouter = asRecord(providerSettings?.openrouter)
  const local = asRecord(providerSettings?.local)
  const deepgramSource = deepgram ?? persisted
  const deepgramCandidate = {
    ...DEFAULT_DEEPGRAM_TRANSCRIPTION_SETTINGS,
    ...deepgramSource,
    endpointingMs:
      typeof deepgramSource.endpointingMs === 'number' &&
      (deepgram !== null ||
        persisted.settingsRevision === 2 ||
        persisted.settingsRevision === 3 ||
        persisted.settingsRevision === 4 ||
        persisted.settingsRevision === 5 ||
        persisted.settingsRevision === 6)
        ? deepgramSource.endpointingMs
        : DEFAULT_DEEPGRAM_TRANSCRIPTION_SETTINGS.endpointingMs,
  }
  const openRouterCandidate = {
    ...DEFAULT_OPENROUTER_TRANSCRIPTION_SETTINGS,
    ...openrouter,
  }
  const localCandidate = {
    ...DEFAULT_LOCAL_TRANSCRIPTION_SETTINGS,
    ...local,
  }
  const transcriptionProvider =
    TRANSCRIPTION_PROVIDERS.find((provider) => provider === persisted.transcriptionProvider) ??
    DEFAULT_SETTINGS.transcriptionProvider
  const translationProvider =
    TRANSLATION_PROVIDERS.find((provider) => provider === persisted.translationProvider) ??
    DEFAULT_SETTINGS.translationProvider
  const translationTargetLanguage = TRANSLATION_TARGET_LANGUAGES.find(
    (targetLanguage) => targetLanguage === persisted.translationTargetLanguage,
  )
  const language = String(deepgramCandidate.language)
  const candidate = {
    ...structuredClone(DEFAULT_SETTINGS),
    ...persisted,
    settingsRevision: 4 as const,
    accentColor: (ACCENT_COLORS as readonly unknown[]).includes(persisted.accentColor)
      ? persisted.accentColor
      : DEFAULT_SETTINGS.accentColor,
    navbarPosition: (NAVBAR_POSITIONS as readonly unknown[]).includes(persisted.navbarPosition)
      ? persisted.navbarPosition
      : DEFAULT_SETTINGS.navbarPosition,
    transcriptionProvider,
    transcriptionProviderSettings: {
      deepgram: {
        ...deepgramCandidate,
        model: canonicalizeDeepgramModel(String(deepgramCandidate.model)),
        language,
        ...(language.startsWith('en') ? {} : { redaction: 'none' as const }),
      },
      openrouter: openRouterCandidate,
      local: localCandidate,
    },
    translationProvider,
    translationEnabled:
      typeof persisted.translationEnabled === 'boolean'
        ? persisted.translationEnabled
        : translationTargetLanguage !== undefined,
    translationTargetLanguage:
      translationTargetLanguage ?? DEFAULT_SETTINGS.translationTargetLanguage,
    speakerDeviceId:
      typeof persisted.speakerDeviceId === 'string' ? persisted.speakerDeviceId : 'default',
    speakerEnabled:
      typeof persisted.speakerEnabled === 'boolean'
        ? persisted.speakerEnabled
        : typeof persisted.systemAudioEnabled === 'boolean'
          ? persisted.systemAudioEnabled
          : DEFAULT_SETTINGS.speakerEnabled,
  }
  const parsed = settingsSchema.safeParse(candidate)
  if (parsed.success) return parsed.data
  return settingsSchema.parse({
    ...structuredClone(DEFAULT_SETTINGS),
    uiLanguage: (APP_LOCALES as readonly unknown[]).includes(candidate.uiLanguage)
      ? candidate.uiLanguage
      : DEFAULT_SETTINGS.uiLanguage,
    theme: (THEME_MODES as readonly unknown[]).includes(candidate.theme)
      ? candidate.theme
      : DEFAULT_SETTINGS.theme,
    transcriptionProviderSettings: {
      deepgram: DEFAULT_DEEPGRAM_TRANSCRIPTION_SETTINGS,
      openrouter: DEFAULT_OPENROUTER_TRANSCRIPTION_SETTINGS,
      local: DEFAULT_LOCAL_TRANSCRIPTION_SETTINGS,
    },
  })
}
