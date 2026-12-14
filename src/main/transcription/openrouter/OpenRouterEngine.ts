import { APP_REPO_URL } from '@shared/appInfo'
import type { OpenRouterTranscriptionSettings } from '@shared/transcription'
import type { AppSettings, AudioSource, TranscriptResultEvent } from '@shared/types'
import { z } from 'zod'
import type { AppLogger } from '../../logging/Logger'
import { httpFetch } from '../../net/HttpClient'
import { RestTranscriptionStream } from '../core/RestTranscriptionStream'
import type { TranscriptionEngine, TranscriptionStartContext } from '../core/TranscriptionEngine'
import { createPcm16Wav } from '../core/WavEncoder'

interface ActiveOpenRouterOptions {
  sources: AudioSource[]
  apiKey: string
  settings: OpenRouterTranscriptionSettings
  onResult: (event: TranscriptResultEvent) => void
  onError: (source: AudioSource, message: string) => void
}

const responseSchema = z.object({ text: z.string() })

export class OpenRouterEngine implements TranscriptionEngine {
  private readonly streams = new Map<AudioSource, RestTranscriptionStream>()
  private activeOptions: ActiveOpenRouterOptions | null = null

  public constructor(private readonly logger: AppLogger) {}

  public async start(context: TranscriptionStartContext): Promise<void> {
    if (this.streams.size > 0) throw new Error('Transcription is already running.')
    if (!context.apiKey) throw new Error('Configure an OpenRouter API key before starting.')
    const options: ActiveOpenRouterOptions = {
      sources: context.sources,
      apiKey: context.apiKey,
      settings: {
        ...context.settings.transcriptionProviderSettings.openrouter,
        language: context.language,
      },
      onResult: context.onResult,
      onError: context.onError,
    }
    const activeOptions: ActiveOpenRouterOptions = {
      ...options,
      sources: [...options.sources],
    }
    this.activeOptions = activeOptions
    activeOptions.sources.forEach((source) => {
      this.streams.set(source, this.createStream(source, activeOptions))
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
    this.streams.forEach((stream) => {
      stream.setLanguage(language)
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

  private createStream(
    source: AudioSource,
    options: ActiveOpenRouterOptions,
  ): RestTranscriptionStream {
    return new RestTranscriptionStream({
      source,
      language: options.settings.language,
      speed: options.settings.speed,
      transcribe: (pcm) => this.transcribe(pcm),
      onResult: options.onResult,
      onError: (error) => {
        const message = error instanceof Error ? error.message : 'OpenRouter transcription failed.'
        this.logger.error('OpenRouter', 'An audio snapshot could not be transcribed.', error)
        options.onError(source, message)
      },
    })
  }

  private async transcribe(pcm: Uint8Array): Promise<string> {
    const options = this.activeOptions
    if (!options) throw new Error('OpenRouter transcription is not running.')
    const wav = createPcm16Wav(pcm)
    const response = await httpFetch('https://openrouter.ai/api/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': APP_REPO_URL,
        'X-OpenRouter-Title': 'Transcript',
      },
      body: JSON.stringify({
        model: options.settings.model,
        input_audio: { data: wav.toString('base64'), format: 'wav' },
        ...(options.settings.language ? { language: options.settings.language } : {}),
      }),
    })
    if (!response.ok) {
      const detail = (await response.text()).trim().slice(0, 500)
      throw new Error(
        `OpenRouter rejected the audio snapshot (${response.status})${detail ? `: ${detail}` : '.'}`,
      )
    }
    return responseSchema.parse(await response.json()).text
  }
}
