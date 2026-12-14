import type { AppSettings, AudioSource, TranscriptResultEvent } from '@shared/types'

export interface TranscriptionStartContext {
  sources: AudioSource[]
  apiKey: string | null
  settings: AppSettings
  language: string
  onResult: (event: TranscriptResultEvent) => void
  onError: (source: AudioSource, message: string) => void
}

export interface TranscriptionEngine {
  start(context: TranscriptionStartContext): Promise<void>
  send(source: AudioSource, samples: Uint8Array): void
  setSourceEnabled(source: AudioSource, enabled: boolean): Promise<void>
  updateLanguage(settings: AppSettings, language: string): Promise<void>
  stop(): Promise<void>
}
