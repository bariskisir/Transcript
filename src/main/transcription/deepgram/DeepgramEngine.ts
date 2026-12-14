import type { DeepgramTranscriptionSettings } from '@shared/transcription'
import type { AppSettings, AudioSource, TranscriptResultEvent } from '@shared/types'
import type { AppLogger } from '../../logging/Logger'
import type { TranscriptionEngine, TranscriptionStartContext } from '../core/TranscriptionEngine'
import { DeepgramConnection } from './DeepgramConnection'

interface ActiveDeepgramOptions {
  sources: AudioSource[]
  apiKey: string
  settings: DeepgramTranscriptionSettings
  onResult: (event: TranscriptResultEvent) => void
  onError: (source: AudioSource, message: string) => void
}

export class DeepgramEngine implements TranscriptionEngine {
  private readonly connections = new Map<AudioSource, DeepgramConnection>()
  private activeOptions: ActiveDeepgramOptions | null = null

  public constructor(private readonly logger: AppLogger) {}

  public async start(context: TranscriptionStartContext): Promise<void> {
    if (!context.apiKey) throw new Error('Configure a Deepgram API key before starting.')
    await this.openStreams({
      sources: context.sources,
      apiKey: context.apiKey,
      settings: {
        ...context.settings.transcriptionProviderSettings.deepgram,
        language: context.language,
      },
      onResult: context.onResult,
      onError: context.onError,
    })
  }

  public async setSourceEnabled(source: AudioSource, enabled: boolean): Promise<void> {
    const options = this.activeOptions
    if (!options) return
    if (!enabled) {
      options.sources = options.sources.filter((item) => item !== source)
      const connection = this.connections.get(source)
      if (!connection) return
      this.connections.delete(source)
      await connection.close()
      return
    }
    if (this.connections.has(source)) return
    if (!options.sources.includes(source)) options.sources = [...options.sources, source]
    const connection = this.createConnection(source, options)
    this.connections.set(source, connection)
    try {
      await connection.connect()
    } catch (error) {
      if (this.connections.get(source) === connection) this.connections.delete(source)
      options.sources = options.sources.filter((item) => item !== source)
      await connection.close().catch(() => undefined)
      throw error
    }
  }

  public async updateLanguage(settings: AppSettings, language: string): Promise<void> {
    const options = this.activeOptions
    if (!options) return
    const nextOptions: ActiveDeepgramOptions = {
      ...options,
      sources: [...options.sources],
      settings: { ...settings.transcriptionProviderSettings.deepgram, language },
    }
    const connections = [...this.connections.values()]
    this.connections.clear()
    await Promise.allSettled(connections.map((connection) => connection.close()))
    if (this.activeOptions !== options) return
    if (nextOptions.sources.length === 0) {
      this.activeOptions = nextOptions
      return
    }
    await this.openStreams(nextOptions)
  }

  public send(source: AudioSource, samples: Uint8Array): void {
    this.connections.get(source)?.send(samples)
  }

  public async stop(): Promise<void> {
    this.activeOptions = null
    const connections = [...this.connections.values()]
    this.connections.clear()
    await Promise.allSettled(connections.map((connection) => connection.close()))
  }

  private async openStreams(options: ActiveDeepgramOptions): Promise<void> {
    if (this.connections.size > 0) throw new Error('Transcription is already running.')
    try {
      await Promise.all(
        options.sources.map(async (source) => {
          const connection = this.createConnection(source, options)
          this.connections.set(source, connection)
          await connection.connect()
        }),
      )
      this.activeOptions = options
    } catch (error) {
      await this.stop()
      throw error
    }
  }

  private createConnection(
    source: AudioSource,
    options: ActiveDeepgramOptions,
  ): DeepgramConnection {
    return new DeepgramConnection({
      source,
      apiKey: options.apiKey,
      settings: options.settings,
      onResult: options.onResult,
      onError: (message) => options.onError(source, message),
      onDiagnostic: (level, message, details) => {
        if (level === 'error') this.logger.error('Deepgram', message, details)
        else if (level === 'warn') this.logger.warn('Deepgram', message, details)
        else if (level === 'info') this.logger.info('Deepgram', message, details)
        else this.logger.debug('Deepgram', message, details)
      },
    })
  }
}
