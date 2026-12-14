import { join } from 'node:path'
import handyModelCatalogJson from '@shared/handyModelCatalog.json'
import { LOCAL_TRANSCRIPTION_LANGUAGES } from '@shared/localTranscription'

export interface LocalModelCatalogEntry {
  id: string
  name: string
  description: string
  sizeBytes: number
  license: string
  accuracyScore: number
  speedScore: number
  isRecommended: boolean
  languages: readonly string[]
  supportsLanguageDetection: boolean
  engine?: 'transformers' | 'transcribe-cpp'
  family?: string
  filename?: string
  revision?: string
  sha256?: string
  mirrors?: readonly string[]
}

interface HandyCatalogFile {
  filename: string
  quant: string
  size_bytes: number
  sha256: string
}

interface HandyCatalogModel {
  id: string
  revision: string
  name: string
  description: string
  architecture: string
  family: string
  license: string
  languages: string[]
  capabilities: { lang_detect: boolean }
  speed_score: number
  accuracy_score: number
  files: HandyCatalogFile[]
  default_quant: string
  recommended: boolean
}

interface HandyCatalog {
  mirrors: string[]
  models: HandyCatalogModel[]
}

export const ONNX_MODEL_CATALOG: LocalModelCatalogEntry[] = [
  {
    id: 'Xenova/whisper-tiny',
    name: 'Whisper Tiny',
    description: 'Fastest multilingual model with the lowest memory footprint.',
    sizeBytes: 43_622_127,
    license: 'MIT',
    accuracyScore: 2,
    speedScore: 5,
    isRecommended: false,
    languages: LOCAL_TRANSCRIPTION_LANGUAGES,
    supportsLanguageDetection: true,
  },
  {
    id: 'Xenova/whisper-tiny.en',
    name: 'Whisper Tiny English',
    description: 'Smallest and fastest English-only Whisper model.',
    sizeBytes: 42_985_755,
    license: 'MIT',
    accuracyScore: 2,
    speedScore: 5,
    isRecommended: false,
    languages: ['en'],
    supportsLanguageDetection: false,
  },
  {
    id: 'Xenova/whisper-base',
    name: 'Whisper Base',
    description: 'Lightweight multilingual balance between speed and accuracy.',
    sizeBytes: 79_677_901,
    license: 'MIT',
    accuracyScore: 3,
    speedScore: 4,
    isRecommended: false,
    languages: LOCAL_TRANSCRIPTION_LANGUAGES,
    supportsLanguageDetection: true,
  },
  {
    id: 'Xenova/whisper-base.en',
    name: 'Whisper Base English',
    description: 'Fast and lightweight model tuned for English speech.',
    sizeBytes: 79_041_253,
    license: 'MIT',
    accuracyScore: 3,
    speedScore: 4,
    isRecommended: false,
    languages: ['en'],
    supportsLanguageDetection: false,
  },
  {
    id: 'distil-whisper/distil-small.en',
    name: 'Distil Whisper Small English',
    description: 'Fast distilled English model with low memory usage.',
    sizeBytes: 174_768_001,
    license: 'MIT',
    accuracyScore: 4,
    speedScore: 5,
    isRecommended: false,
    languages: ['en'],
    supportsLanguageDetection: false,
  },
  {
    id: 'Xenova/whisper-small',
    name: 'Whisper Small',
    description: 'Uses more memory and compute for stronger multilingual accuracy.',
    sizeBytes: 251_875_316,
    license: 'MIT',
    accuracyScore: 4,
    speedScore: 3,
    isRecommended: false,
    languages: LOCAL_TRANSCRIPTION_LANGUAGES,
    supportsLanguageDetection: true,
  },
  {
    id: 'Xenova/whisper-small.en',
    name: 'Whisper Small English',
    description: 'Medium-sized English model offering improved accuracy.',
    sizeBytes: 251_238_776,
    license: 'MIT',
    accuracyScore: 4,
    speedScore: 3,
    isRecommended: false,
    languages: ['en'],
    supportsLanguageDetection: false,
  },
  {
    id: 'distil-whisper/distil-medium.en',
    name: 'Distil Whisper Medium English',
    description: 'Distilled English model pairing high accuracy with a fast decoder.',
    sizeBytes: 405_006_331,
    license: 'MIT',
    accuracyScore: 5,
    speedScore: 4,
    isRecommended: false,
    languages: ['en'],
    supportsLanguageDetection: false,
  },
  {
    id: 'Xenova/whisper-medium',
    name: 'Whisper Medium',
    description: 'High-accuracy multilingual model suited for faster hardware.',
    sizeBytes: 778_899_072,
    license: 'MIT',
    accuracyScore: 5,
    speedScore: 1,
    isRecommended: false,
    languages: LOCAL_TRANSCRIPTION_LANGUAGES,
    supportsLanguageDetection: true,
  },
  {
    id: 'Xenova/whisper-medium.en',
    name: 'Whisper Medium English',
    description: 'High-accuracy model dedicated to English transcription.',
    sizeBytes: 778_262_518,
    license: 'MIT',
    accuracyScore: 5,
    speedScore: 2,
    isRecommended: false,
    languages: ['en'],
    supportsLanguageDetection: false,
  },
  {
    id: 'onnx-community/whisper-large-v3-turbo',
    name: 'Whisper Large v3 Turbo',
    description: 'High multilingual accuracy with an optimized speed profile.',
    sizeBytes: 1_087_527_940,
    license: 'MIT',
    accuracyScore: 5,
    speedScore: 3,
    isRecommended: false,
    languages: LOCAL_TRANSCRIPTION_LANGUAGES,
    supportsLanguageDetection: true,
  },
  {
    id: 'Xenova/whisper-large-v3',
    name: 'Whisper Large v3',
    description: 'Highest multilingual accuracy requiring substantial memory.',
    sizeBytes: 1_563_089_365,
    license: 'MIT',
    accuracyScore: 5,
    speedScore: 1,
    isRecommended: false,
    languages: LOCAL_TRANSCRIPTION_LANGUAGES,
    supportsLanguageDetection: true,
  },
]

const HANDY_CATALOG = handyModelCatalogJson as HandyCatalog

export const TRANSCRIBE_CPP_CATALOG: LocalModelCatalogEntry[] = HANDY_CATALOG.models.map(
  (model) => {
    const file =
      model.files.find((candidate) => candidate.quant === model.default_quant) ?? model.files[0]
    if (!file) throw new Error(`Handy catalog model ${model.id} has no downloadable file.`)
    return {
      id: model.id,
      name: model.name,
      description: model.description,
      sizeBytes: file.size_bytes,
      license: model.license,
      accuracyScore: Math.max(0, Math.min(5, Math.round(model.accuracy_score / 20))),
      speedScore: Math.max(0, Math.min(5, Math.round(model.speed_score / 20))),
      isRecommended: model.name.toLocaleLowerCase('en-US').includes('qwen3'),
      languages: model.languages,
      supportsLanguageDetection: model.capabilities.lang_detect,
      engine: 'transcribe-cpp',
      family: model.family || model.architecture,
      filename: file.filename,
      revision: model.revision,
      sha256: file.sha256,
      mirrors: HANDY_CATALOG.mirrors,
    }
  },
)

export const LOCAL_MODEL_CATALOG: LocalModelCatalogEntry[] = [
  ...ONNX_MODEL_CATALOG,
  ...TRANSCRIBE_CPP_CATALOG,
]

export const supportsTranscribeCppPlatform = (
  platform: NodeJS.Platform = process.platform,
  architecture: string = process.arch,
): boolean =>
  (platform === 'win32' && architecture === 'x64') ||
  (platform === 'linux' && (architecture === 'x64' || architecture === 'arm64')) ||
  (platform === 'darwin' && (architecture === 'x64' || architecture === 'arm64'))

export const resolveManagedModelBundle = (cacheDirectory: string, modelId: string): string =>
  join(cacheDirectory, ...modelId.split('/'))

export const supportsOnnxLanguageOptions = (modelId: string): boolean => {
  const entry = ONNX_MODEL_CATALOG.find((candidate) => candidate.id === modelId)
  return (
    !entry ||
    entry.supportsLanguageDetection ||
    entry.languages.some((language) => language !== 'en')
  )
}
