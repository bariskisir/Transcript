import { APP_LOCALES } from '@shared/constants'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import type { BootstrapPayload, SessionDocument, TranslationSegment } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { LOCALE_RESOURCES, resolveInitialLocale, translate } from '../src/renderer/src/i18n'
import { AppStore } from '../src/renderer/src/state/AppStore'
import { SettingsPersistenceQueue } from '../src/renderer/src/state/SettingsPersistenceQueue'
import { isTranscriptionProviderReady } from '../src/renderer/src/utils/transcriptionReadiness'
import { formatBytes, formatDuration } from '../src/renderer/src/utils/formatters'
import { getSearchMatchScore } from '../src/renderer/src/utils/modelSearch'

const collectLeafEntries = (value: unknown, prefix = ''): Array<[string, string]> => {
  if (typeof value === 'string') return [[prefix, value]]
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) =>
    collectLeafEntries(child, prefix ? `${prefix}.${key}` : key),
  )
}

const createSampleSession = (): SessionDocument => ({
  id: '11111111-1111-4111-8111-111111111111',
  title: 'New Session',
  isDefaultTitle: true,
  language: 'en',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  durationMs: 0,
  segments: [],
  translations: [],
})

const createSampleTranslation = (): TranslationSegment => ({
  id: '22222222-2222-4222-8222-222222222222',
  provider: 'google',
  sourceText: 'Hello world.',
  text: 'Merhaba dünya.',
  sourceLanguage: 'en',
  targetLanguage: 'tr',
  sourceSegmentIds: ['33333333-3333-4333-8333-333333333333'],
  sourceStartIndex: 0,
  sourceEndIndex: 1,
  createdAt: '2026-01-01T00:00:01.000Z',
})

describe('Renderer Store, i18n, and Utilities', () => {
  it('hydrates AppStore and stores transcript segments and translations immutably', () => {
    const store = new AppStore()
    const payload: BootstrapPayload = {
      settings: structuredClone(DEFAULT_SETTINGS),
      sessions: [],
      currentSession: createSampleSession(),
      hasApiKeys: { deepgram: true, openrouter: false },
      environmentApiKeys: { DEEPGRAM_API_KEY: 'dg-env-key' },
      deepgramModels: [],
      openRouterModels: [],
      localModels: [],
      localEngineState: { state: 'unloaded' },
      sidebar: { open: false, compact: true, width: 172 },
      platform: 'win32',
      version: '3.13.0',
    }

    expect(store.getState().sessionsSidebarOpen).toBe(false)
    store.hydrate(payload)
    expect(store.getState().initialized).toBe(true)
    expect(store.getState().sessionsSidebarOpen).toBe(false)
    expect(store.getState().sessionsSidebarWidth).toBe(172)
    store.setSessionsSidebarWidth(90)
    expect(store.getState().sessionsSidebarWidth).toBe(140)
    store.setSessionsSidebarWidth(999)
    expect(store.getState().sessionsSidebarWidth).toBe(420)
    expect(store.getState().compactMode).toBe(true)
    expect(store.getState().environmentApiKeys.DEEPGRAM_API_KEY).toBe('dg-env-key')
    expect(isTranscriptionProviderReady(store.getState())).toBe(true)

    store.receiveTranscriptResult({
      source: 'speaker',
      text: 'Working on it',
      isFinal: false,
      speechFinal: false,
      confidence: 0.9,
    })
    expect(store.getState().interim.speaker).toBe('Working on it')

    const segment = {
      id: '33333333-3333-4333-8333-333333333333',
      source: 'speaker' as const,
      text: 'Hello world.',
      confidence: 0.98,
      createdAt: '2026-01-01T00:00:01.000Z',
      offsetMs: 500,
    }
    store.receiveTranscriptResult({
      source: 'speaker',
      text: 'Hello world.',
      isFinal: true,
      speechFinal: true,
      confidence: 0.98,
      segment,
    })
    expect(store.getState().currentSession?.segments).toEqual([segment])
    expect(store.getState().interim.speaker).toBe('')

    store.receiveTranslationResult({
      sessionId: payload.currentSession.id,
      translation: createSampleTranslation(),
    })
    expect(store.getState().currentSession?.translations).toHaveLength(1)
    expect(store.getState().currentSession?.translations[0]?.text).toBe('Merhaba dünya.')
  })

  it('serializes settings persistence calls in order', async () => {
    const queue = new SettingsPersistenceQueue()
    const order: string[] = []
    await Promise.all([
      queue.enqueue({ theme: 'dark' }, async () => {
        await new Promise((resolve) => setTimeout(resolve, 20))
        order.push('dark')
        return { ...structuredClone(DEFAULT_SETTINGS), theme: 'dark' }
      }),
      queue.enqueue({ theme: 'light' }, async () => {
        order.push('light')
        return { ...structuredClone(DEFAULT_SETTINGS), theme: 'light' }
      }),
    ])
    expect(order).toEqual(['dark', 'light'])
  })

  it('keeps all 10 locales complete, interpolated, and free of UTF-8 mojibake', () => {
    const englishKeys = collectLeafEntries(LOCALE_RESOURCES.en)
      .map(([key]) => key)
      .sort()
    for (const locale of APP_LOCALES) {
      const entries = collectLeafEntries(LOCALE_RESOURCES[locale])
      expect(entries.map(([key]) => key).sort()).toEqual(englishKeys)
      for (const [key, value] of entries) {
        expect(value.trim().length, `${locale}:${key}`).toBeGreaterThan(0)
        expect(value, `${locale}:${key}`).not.toContain('â€')
        expect(value, `${locale}:${key}`).not.toContain('Ä°')
        expect(value, `${locale}:${key}`).not.toContain('Ã¼')
      }
    }

    expect(translate('en', 'settings.version', { version: '3.13.0' })).toBe('Version 3.13.0')
    expect(resolveInitialLocale('tr-TR')).toBe('tr')
    expect(resolveInitialLocale('unknown-XX')).toBe('en')
  })

  it('ranks fuzzy model matches and formats durations and bytes', () => {
    const exactScore = getSearchMatchScore('whisper', [
      { value: 'Whisper Turbo', weight: 0, allowAbbreviation: true },
    ])
    const missScore = getSearchMatchScore('claude', [
      { value: 'Whisper Turbo', weight: 0, allowAbbreviation: true },
    ])
    expect(exactScore).not.toBeNull()
    expect(missScore).toBeNull()
    expect(formatDuration(3_665_000)).toBe('01:01:05')
    expect(formatBytes(1_048_576)).toBe('1.0 MB')
  })
})
