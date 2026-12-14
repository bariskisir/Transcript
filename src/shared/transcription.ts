import {
  DEEPGRAM_DEFAULT_MODEL,
  type DeepgramDiarization,
  type DeepgramRedaction,
} from './deepgram'

export const TRANSCRIPTION_PROVIDERS = ['deepgram', 'openrouter', 'local'] as const
export const REMOTE_TRANSCRIPTION_PROVIDERS = ['deepgram', 'openrouter'] as const
export const REST_TRANSCRIPTION_SPEEDS = ['low', 'medium', 'high'] as const

export type TranscriptionProvider = (typeof TRANSCRIPTION_PROVIDERS)[number]
export type RemoteTranscriptionProvider = (typeof REMOTE_TRANSCRIPTION_PROVIDERS)[number]
export type RestTranscriptionSpeed = (typeof REST_TRANSCRIPTION_SPEEDS)[number]

export const TRANSCRIPTION_PROVIDER_ENV_VARS: Record<RemoteTranscriptionProvider, string> = {
  deepgram: 'DEEPGRAM_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
}

export const getTranscriptionProviderEnvVar = (provider: RemoteTranscriptionProvider): string =>
  TRANSCRIPTION_PROVIDER_ENV_VARS[provider]

export interface TranscriptionProviderCapabilities {
  requiresApiKey: boolean
  transport: 'websocket' | 'rest' | 'local'
  supportsSpeed: boolean
  supportsAutoLanguage: boolean
}

export const TRANSCRIPTION_PROVIDER_CAPABILITIES: Record<
  TranscriptionProvider,
  TranscriptionProviderCapabilities
> = {
  deepgram: {
    requiresApiKey: true,
    transport: 'websocket',
    supportsSpeed: false,
    supportsAutoLanguage: false,
  },
  openrouter: {
    requiresApiKey: true,
    transport: 'rest',
    supportsSpeed: true,
    supportsAutoLanguage: true,
  },
  local: {
    requiresApiKey: false,
    transport: 'local',
    supportsSpeed: false,
    supportsAutoLanguage: true,
  },
}

export const getActiveTranscriptionLanguage = (
  settings: TranscriptionProviderSettings[TranscriptionProvider],
): string => settings.language

export interface DeepgramTranscriptionSettings {
  language: string
  model: string
  modelVersion: string
  punctuate: boolean
  smartFormat: boolean
  numerals: boolean
  profanityFilter: boolean
  diarization: DeepgramDiarization
  redaction: DeepgramRedaction
  endpointingMs: number
  utteranceEndEnabled: boolean
  utteranceEndMs: number
  vocabulary: string[]
  mipOptOut: boolean
}

export interface OpenRouterTranscriptionSettings {
  model: string
  language: string
  speed: RestTranscriptionSpeed
}

export interface LocalTranscriptionSettings {
  modelId: string
  language: string
}

export interface TranscriptionProviderSettings {
  deepgram: DeepgramTranscriptionSettings
  openrouter: OpenRouterTranscriptionSettings
  local: LocalTranscriptionSettings
}

export type DeepgramTranscriptionSettingsPatch = {
  [Key in keyof DeepgramTranscriptionSettings]?: DeepgramTranscriptionSettings[Key] | undefined
}

export type OpenRouterTranscriptionSettingsPatch = {
  [Key in keyof OpenRouterTranscriptionSettings]?: OpenRouterTranscriptionSettings[Key] | undefined
}

export type LocalTranscriptionSettingsPatch = {
  [Key in keyof LocalTranscriptionSettings]?: LocalTranscriptionSettings[Key] | undefined
}

export type TranscriptionProviderSettingsPatch = {
  deepgram?: DeepgramTranscriptionSettingsPatch | undefined
  openrouter?: OpenRouterTranscriptionSettingsPatch | undefined
  local?: LocalTranscriptionSettingsPatch | undefined
}

export const DEFAULT_DEEPGRAM_TRANSCRIPTION_SETTINGS: DeepgramTranscriptionSettings = {
  language: 'en',
  model: DEEPGRAM_DEFAULT_MODEL,
  modelVersion: 'latest',
  punctuate: true,
  smartFormat: true,
  numerals: true,
  profanityFilter: false,
  diarization: 'off',
  redaction: 'none',
  endpointingMs: 10,
  utteranceEndEnabled: true,
  utteranceEndMs: 1_000,
  vocabulary: [],
  mipOptOut: false,
}

export const DEFAULT_OPENROUTER_TRANSCRIPTION_SETTINGS: OpenRouterTranscriptionSettings = {
  model: 'openai/whisper-large-v3-turbo',
  language: '',
  speed: 'low',
}

export const DEFAULT_LOCAL_TRANSCRIPTION_SETTINGS: LocalTranscriptionSettings = {
  modelId: '',
  language: 'auto',
}
