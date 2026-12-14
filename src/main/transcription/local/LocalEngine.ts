import type { LocalTranscriptionSettings } from '@shared/transcription'
import type { AppSettings, AudioSource, TranscriptResultEvent } from '@shared/types'
import type { AppLogger } from '../../logging/Logger'
import { RestTranscriptionStream } from '../core/RestTranscriptionStream'
import type { TranscriptionEngine, TranscriptionStartContext } from '../core/TranscriptionEngine'
import type { LocalModelManager } from './LocalModelManager'

interface ActiveLocalOptions {
  sources: AudioSource[]
  settings: LocalTranscriptionSettings
  onResult: (event: TranscriptResultEvent) => void
  onError: (source: AudioSource, message: string) => void
}

export class LocalEngine implements TranscriptionEngine {
  private readonly streams = new Map<AudioSource, RestTranscriptionStream>()
  private activeOptions: ActiveLocalOptions | null = null

  public constructor(
    private readonly models: LocalModelManager,
    private readonly logger: AppLogger,
  ) {}

  public async start(context: TranscriptionStartContext): Promise<void> {
    if (this.streams.size > 0) throw new Error('Local transcription is already running.')
    const settings: LocalTranscriptionSettings = {
      ...context.settings.transcriptionProviderSettings.local,
      language: context.language,
    }
    if (!settings.modelId) throw new Error('Select a downloaded Local model first.')
    await this.models.select(settings.modelId)
    const options: ActiveLocalOptions = {
      sources: [...context.sources],
      settings,
      onResult: context.onResult,
      onError: context.onError,
    }
    this.activeOptions = options
    options.sources.forEach((source) => {
      this.streams.set(source, this.createStream(source, options))
    })
  }

  public async setSourceEnabled(source: AudioSource, enabled: boolean): Promise<void> {
    const options = this.activeOptions
    if (!options) return
    if (!enabled) {
      options.sources = options.sources.filter((item) => item !== source)
      const stream = this.streams.get(source)
      if (!stream) return
      this.streams.delete(source)
      await stream.close()
      return
    }
    if (this.streams.has(source)) return
    if (!options.sources.includes(source)) options.sources = [...options.sources, source]
    this.streams.set(source, this.createStream(source, options))
  }

  public async updateLanguage(_settings: AppSettings, language: string): Promise<void> {
    if (!this.activeOptions) return
    this.activeOptions = {
      ...this.activeOptions,
      settings: { ...this.activeOptions.settings, language },
    }
    const streamLanguage = this.resolveStreamLanguage(language)
    this.streams.forEach((stream) => {
      stream.setLanguage(streamLanguage)
    })
  }

  public send(source: AudioSource, samples: Uint8Array): void {
    this.streams.get(source)?.send(samples)
  }

  public async stop(): Promise<void> {
    const streams = [...this.streams.values()]
    this.streams.clear()
    await Promise.all(streams.map((stream) => stream.close()))
    this.activeOptions = null
  }

  private createStream(source: AudioSource, options: ActiveLocalOptions): RestTranscriptionStream {
    return new RestTranscriptionStream({
      source,
      language: this.resolveStreamLanguage(options.settings.language),
      speed: 'medium',
      transcribe: (pcm) => {
        const active = this.activeOptions
        if (!active) throw new Error('Local transcription is not running.')
        return this.models.transcribe(pcm, active.settings.language)
      },
      onResult: options.onResult,
      onError: (error) => {
        const message = error instanceof Error ? error.message : 'Local transcription failed.'
        this.logger.error(
          'LocalTranscription',
          'An audio snapshot could not be transcribed.',
          error,
        )
        options.onError(source, message)
      },
    })
  }

  private resolveStreamLanguage(language: string): string {
    return language === 'auto' ? '' : language
  }
}
