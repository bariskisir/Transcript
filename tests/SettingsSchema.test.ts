import { DEFAULT_SETTINGS } from '@shared/defaults'
import { describe, expect, it } from 'vitest'
import {
  parsePersistedSettings,
  settingsPatchSchema,
  settingsSchema,
} from '../src/main/settings/SettingsSchema'

describe('SettingsSchema', () => {
  it('returns transcript defaults when persisted data is missing or invalid', () => {
    expect(parsePersistedSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parsePersistedSettings('corrupt')).toEqual(DEFAULT_SETTINGS)
    expect(parsePersistedSettings({ settingsRevision: 999 })).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.settingsRevision).toBe(4)
    expect(DEFAULT_SETTINGS.contentProtection).toBe(true)
    expect(DEFAULT_SETTINGS.showTaskbar).toBe(true)
    expect(DEFAULT_SETTINGS.showTrayIcon).toBe(false)
    expect(DEFAULT_SETTINGS.accentColor).toBe('default')
    expect(DEFAULT_SETTINGS.translationProvider).toBe('google')
    expect(DEFAULT_SETTINGS.translationTargetLanguage).toBe('tr')
    expect(DEFAULT_SETTINGS.translationEnabled).toBe(false)
  })

  it('migrates legacy single-language and dual-language payloads to revision 4', () => {
    const legacySingleLanguage = {
      settingsRevision: 1,
      uiLanguage: 'de',
      theme: 'dark',
      language: 'tr',
      systemAudioEnabled: false,
      speakerDeviceId: 'speaker-1',
      translationTargetLanguage: 'fr',
    }
    const migratedSingle = parsePersistedSettings(legacySingleLanguage)
    expect(migratedSingle.settingsRevision).toBe(4)
    expect(migratedSingle.uiLanguage).toBe('de')
    expect(migratedSingle.theme).toBe('dark')
    expect(migratedSingle.transcriptionProviderSettings.deepgram.language).toBe('tr')
    expect(migratedSingle.transcriptionProviderSettings.deepgram.redaction).toBe('none')
    expect(migratedSingle.speakerEnabled).toBe(false)
    expect(migratedSingle.speakerDeviceId).toBe('speaker-1')
    expect(migratedSingle.translationEnabled).toBe(true)
    expect(migratedSingle.translationTargetLanguage).toBe('fr')

    const legacyDualLanguage = {
      settingsRevision: 6,
      uiLanguage: 'tr',
      theme: 'light',
      navbarPosition: 'left',
      pageZoom: 1.2,
      timeFormat: '12-hour',
      transcriptionProvider: 'deepgram',
      transcriptionProviderSettings: {
        deepgram: {
          model: 'nova-3',
          language: 'ja',
          secondaryLanguage: 'en',
          activeLanguage: 'second',
          redaction: 'pii',
        },
        openrouter: {
          model: 'openai/whisper-large-v3-turbo',
          language: 'tr',
          secondaryLanguage: 'en',
          activeLanguage: 'first',
          speed: 'high',
        },
        local: {
          modelId: 'Xenova/whisper-small',
          language: 'auto',
          secondaryLanguage: 'tr',
          activeLanguage: 'first',
        },
      },
      targetPosition: 'Staff Engineer',
      alwaysOnTop: true,
      contentProtection: false,
      windowOpacity: 0.8,
      translationEnabled: true,
      translationTargetLanguage: 'de',
    }

    const migratedDual = parsePersistedSettings(legacyDualLanguage)
    expect(migratedDual.settingsRevision).toBe(4)
    expect(migratedDual.uiLanguage).toBe('tr')
    expect(migratedDual.theme).toBe('light')
    expect(migratedDual.navbarPosition).toBe('left')
    expect(migratedDual.pageZoom).toBe(1.2)
    expect(migratedDual.unattendedUpdates).toBe(false)
    expect(migratedDual.transcriptionProviderSettings.deepgram.model).toBe('nova-3-general')
    expect(migratedDual.transcriptionProviderSettings.deepgram.language).toBe('ja')
    expect(migratedDual.transcriptionProviderSettings.deepgram.redaction).toBe('none')
    expect('secondaryLanguage' in migratedDual.transcriptionProviderSettings.deepgram).toBe(false)
    expect('activeLanguage' in migratedDual.transcriptionProviderSettings.deepgram).toBe(false)
    expect('targetPosition' in migratedDual).toBe(false)
    expect(migratedDual.alwaysOnTop).toBe(true)
    expect(migratedDual.contentProtection).toBe(false)
    expect(migratedDual.windowOpacity).toBe(0.8)
    expect(migratedDual.translationEnabled).toBe(true)
    expect(migratedDual.translationTargetLanguage).toBe('de')
  })

  it('validates partial settings patches strictly', () => {
    const parsed = settingsPatchSchema.parse({
      theme: 'dark',
      accentColor: 'orange',
      windowOpacity: 0.7,
      unattendedUpdates: true,
      transcriptionProviderSettings: {
        deepgram: { endpointingMs: 400, vocabulary: ['Kubernetes', 'TypeScript'] },
      },
    })
    expect(parsed.theme).toBe('dark')
    expect(parsed.accentColor).toBe('orange')
    expect(parsed.windowOpacity).toBe(0.7)
    expect(parsed.unattendedUpdates).toBe(true)
    expect(parsed.transcriptionProviderSettings?.deepgram?.endpointingMs).toBe(400)

    expect(() => settingsPatchSchema.parse({ windowOpacity: 5 })).toThrow()
    expect(() => settingsPatchSchema.parse({ accentColor: 'neon' })).toThrow()
    expect(() => settingsPatchSchema.parse({ unknownKey: true })).toThrow()
  })

  it('enforces tray dependencies and English-only streaming redaction', () => {
    expect(() =>
      settingsSchema.parse({
        ...structuredClone(DEFAULT_SETTINGS),
        startMinimized: true,
        showTrayIcon: false,
      }),
    ).toThrow()

    const trayEnabled = settingsSchema.parse({
      ...structuredClone(DEFAULT_SETTINGS),
      showTrayIcon: true,
      startMinimized: true,
      minimizeToTrayOnClose: true,
    })
    expect(trayEnabled.showTrayIcon).toBe(true)
    expect(trayEnabled.startMinimized).toBe(true)

    expect(() =>
      settingsSchema.parse({
        ...structuredClone(DEFAULT_SETTINGS),
        transcriptionProviderSettings: {
          ...structuredClone(DEFAULT_SETTINGS.transcriptionProviderSettings),
          deepgram: {
            ...structuredClone(DEFAULT_SETTINGS.transcriptionProviderSettings.deepgram),
            language: 'tr',
            redaction: 'pii',
          },
        },
      }),
    ).toThrow()
  })
})
