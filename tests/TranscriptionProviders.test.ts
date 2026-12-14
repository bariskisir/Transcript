import { DEFAULT_SETTINGS } from '@shared/defaults'
import { describe, expect, it } from 'vitest'
import { stripTranscriptOverlap } from '../src/main/transcription/core/RestTranscriptionStream'
import { createPcm16Wav } from '../src/main/transcription/core/WavEncoder'
import {
  formatDeepgramModelName,
  parseDeepgramCatalog,
  reconcileDeepgramSettings,
} from '../src/main/transcription/deepgram/DeepgramCatalogClient'
import { buildDeepgramEndpoint } from '../src/main/transcription/deepgram/DeepgramEndpoint'
import { parseDeepgramMessage } from '../src/main/transcription/deepgram/DeepgramMessageParser'
import {
  ONNX_MODEL_CATALOG,
  supportsOnnxLanguageOptions,
  supportsTranscribeCppPlatform,
} from '../src/main/transcription/local/LocalModelCatalog'
import { parseOpenRouterCatalog } from '../src/main/transcription/openrouter/OpenRouterCatalogClient'

describe('Transcription Providers & Utilities', () => {
  it('builds Deepgram endpoints and parses streaming messages', () => {
    const endpoint = buildDeepgramEndpoint({
      ...DEFAULT_SETTINGS.transcriptionProviderSettings.deepgram,
      vocabulary: ['Kubernetes', 'PostgreSQL'],
      diarization: 'latest',
      redaction: 'pii',
    })
    const url = new URL(endpoint)
    expect(url.protocol).toBe('wss:')
    expect(url.searchParams.get('model')).toBe('nova-3-general')
    expect(url.searchParams.getAll('keyterm')).toEqual(['Kubernetes', 'PostgreSQL'])
    expect(url.searchParams.get('diarize_model')).toBe('latest')
    expect(url.searchParams.get('redact')).toBe('pii')

    const parsed = parseDeepgramMessage(
      'speaker',
      JSON.stringify({
        type: 'Results',
        is_final: true,
        speech_final: true,
        channel: { alternatives: [{ transcript: 'Tell me about caching.', confidence: 0.96 }] },
      }),
    )
    expect(parsed).toEqual({
      source: 'speaker',
      text: 'Tell me about caching.',
      isFinal: true,
      speechFinal: true,
      confidence: 0.96,
    })
    expect(parseDeepgramMessage('speaker', '{invalid')).toBeNull()
  })

  it('parses provider catalogs and reconciles a single Deepgram speech language', () => {
    expect(formatDeepgramModelName('nova-3-medical')).toBe('Nova-3 Medical')
    const dgModels = parseDeepgramCatalog({
      stt: [
        {
          name: 'Nova-3 General',
          canonical_name: 'nova-3-general',
          architecture: 'nova-3',
          languages: ['en', 'tr'],
          streaming: true,
        },
        {
          name: 'Batch Only',
          canonical_name: 'batch-only',
          architecture: 'whisper',
          languages: ['en'],
          streaming: false,
        },
      ],
    })
    expect(dgModels.map((model) => model.id)).toEqual(['nova-3-general'])

    const reconciled = reconcileDeepgramSettings(
      {
        ...DEFAULT_SETTINGS.transcriptionProviderSettings.deepgram,
        model: 'nova-3',
        language: 'ja',
        redaction: 'pii',
      },
      dgModels,
    )
    expect(reconciled.model).toBe('nova-3-general')
    expect(reconciled.language).toBe('en')
    expect('secondaryLanguage' in reconciled).toBe(false)

    const trModels = parseDeepgramCatalog({
      stt: [
        {
          name: 'Nova-3 General',
          canonical_name: 'nova-3-general',
          architecture: 'nova-3',
          languages: ['tr'],
          streaming: true,
        },
      ],
    })
    const nonEnglish = reconcileDeepgramSettings(
      {
        ...DEFAULT_SETTINGS.transcriptionProviderSettings.deepgram,
        language: 'xx',
        redaction: 'pii',
      },
      trModels,
    )
    expect(nonEnglish.language).toBe('tr')
    expect(nonEnglish.redaction).toBe('none')

    const orModels = parseOpenRouterCatalog({
      data: [
        {
          slug: 'openai/whisper-large-v3-turbo',
          name: 'Whisper Turbo',
          output_modalities: ['transcription'],
          endpoint: {
            display_pricing: [{ kind: 'unit', price: '0.0006667', unitLabel: '/minute' }],
          },
        },
      ],
    })
    expect(orModels).toHaveLength(1)
    expect(orModels[0]?.hourlyPriceUsd).toBeCloseTo(0.04, 3)
  })

  it('encodes valid PCM16 WAV headers and strips rollover overlap cleanly', () => {
    const pcm = new Uint8Array(64)
    const wav = createPcm16Wav(pcm)
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE')
    expect(wav.readUInt32LE(24)).toBe(16_000)
    expect(wav.readUInt32LE(40)).toBe(64)
    expect(wav.byteLength).toBe(108)

    expect(
      stripTranscriptOverlap(
        'we built a distributed queue',
        'distributed queue using redis streams',
        'en',
      ),
    ).toBe('using redis streams')
  })

  it('provides English local model catalog metadata and platform checks', () => {
    expect(ONNX_MODEL_CATALOG.length).toBeGreaterThan(0)
    for (const entry of ONNX_MODEL_CATALOG) {
      expect(entry.description).not.toMatch(/[ğüşöçıİĞÜŞÖÇ]/)
    }
    expect(supportsOnnxLanguageOptions('Xenova/whisper-tiny')).toBe(true)
    expect(supportsOnnxLanguageOptions('Xenova/whisper-tiny.en')).toBe(false)
    expect(supportsTranscribeCppPlatform('win32', 'x64')).toBe(true)
    expect(supportsTranscribeCppPlatform('win32', 'ia32')).toBe(false)
  })
})
