import type { TranscriptionProvider } from '@shared/transcription'
import type { TranscriptionEngine } from './core/TranscriptionEngine'

export class TranscriptionRegistry {
  private readonly engines: Record<TranscriptionProvider, TranscriptionEngine>

  public constructor(engines: Record<TranscriptionProvider, TranscriptionEngine>) {
    this.engines = engines
  }

  public get(provider: TranscriptionProvider): TranscriptionEngine {
    return this.engines[provider]
  }
}
