import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { CredentialStore } from '../src/main/credentials/CredentialStore'
import { renderSession } from '../src/main/sessions/SessionExporter'
import { SessionStore } from '../src/main/sessions/SessionStore'
import { SettingsStore } from '../src/main/settings/SettingsStore'

const tempDirs: string[] = []

const createTempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'transcript-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) await rm(dir, { recursive: true, force: true })
  }
})

describe('SettingsStore & SessionStore', () => {
  it('persists serialized settings patches without losing concurrent updates', async () => {
    const dir = await createTempDir()
    const store = new SettingsStore(dir)
    await store.initialize()

    await Promise.all([
      store.updateSettings({ uiLanguage: 'tr' }),
      store.updateSettings({ alwaysOnTop: true }),
      store.updateSettings({ unattendedUpdates: true }),
      store.updateSettings({
        transcriptionProviderSettings: { deepgram: { endpointingMs: 450 } },
      }),
    ])

    const loaded = await store.loadSettings()
    expect(loaded.uiLanguage).toBe('tr')
    expect(loaded.alwaysOnTop).toBe(true)
    expect(loaded.unattendedUpdates).toBe(true)
    expect(loaded.transcriptionProviderSettings.deepgram.endpointingMs).toBe(450)
  })

  it('manages session documents, translations, legacy migrations, and exports', async () => {
    const dir = await createTempDir()
    const legacyDirectory = join(dir, 'transcripts')
    await mkdir(legacyDirectory, { recursive: true })
    const legacyId = randomUUID()
    await writeFile(
      join(legacyDirectory, `${legacyId}.json`),
      JSON.stringify({
        id: legacyId,
        title: '2026-01-02 \u00b7 03:04',
        language: 'en',
        createdAt: '2026-01-02T03:04:00.000Z',
        updatedAt: '2026-01-02T03:04:00.000Z',
        durationMs: 1_000,
        segments: [
          {
            id: randomUUID(),
            source: 'system',
            text: 'Legacy meeting notes.',
            confidence: 0.9,
            createdAt: '2026-01-02T03:04:01.000Z',
            offsetMs: 1_000,
          },
        ],
      }),
      'utf8',
    )

    const store = new SessionStore(dir)
    await store.initialize()
    const migrated = await store.getSession(legacyId)
    expect(migrated.title).toBe('New Session')
    expect(migrated.isDefaultTitle).toBe(true)
    expect(migrated.segments[0]?.source).toBe('speaker')
    expect(migrated.translations).toEqual([])

    const session = await store.createSession('en')
    expect(session.isDefaultTitle).toBe(true)

    const emptyDelete = await store.deleteSession(legacyId)
    expect(emptyDelete.deleted).toBe(true)

    const segmentId = randomUUID()
    await store.appendSegment(session.id, {
      id: segmentId,
      source: 'speaker',
      text: 'How would you design a distributed rate limiter?',
      confidence: 0.98,
      createdAt: new Date().toISOString(),
      offsetMs: 12_500,
    })

    const translation = {
      id: randomUUID(),
      provider: 'google' as const,
      sourceText: 'How would you design a distributed rate limiter?',
      text: 'Dağıtık bir hız sınırlayıcı nasıl tasarlarsınız?',
      sourceLanguage: 'en',
      targetLanguage: 'tr' as const,
      sourceSegmentIds: [segmentId],
      sourceStartIndex: 0,
      sourceEndIndex: 1,
      createdAt: new Date().toISOString(),
    }
    await store.appendTranslation(session.id, translation)

    const renamed = await store.renameSession(session.id, 'System Design Round')
    expect(renamed.title).toBe('System Design Round')
    expect(renamed.isDefaultTitle).toBe(false)
    expect(renamed.translations).toHaveLength(1)

    const txt = renderSession(renamed, 'txt')
    expect(txt).toContain('System Design Round')
    expect(txt).toContain('[00:12] Speaker: How would you design a distributed rate limiter?')
    expect(txt).not.toContain('Translation (tr)')

    const translatedTxt = renderSession(renamed, 'txt', true, 'google', 'tr')
    expect(translatedTxt).toContain('Translation (tr)')
    expect(translatedTxt).toContain('Dağıtık bir hız sınırlayıcı nasıl tasarlarsınız?')

    const json = JSON.parse(renderSession(renamed, 'json')) as { id: string }
    expect(json.id).toBe(session.id)

    const deleted = await store.deleteSession(session.id)
    expect(deleted.deleted).toBe(true)
    expect(deleted.replacement).toBeDefined()

    const afterReset = await store.deleteAllSessions('en')
    expect(afterReset).toHaveLength(1)
  })

  it('reads environment API keys read-only and stores local keys as plain JSON', async () => {
    const dir = await createTempDir()
    const credentials = new CredentialStore(join(dir, 'credentials.json'), {
      DEEPGRAM_API_KEY: 'dg-from-environment-123456',
    })

    expect(credentials.getEnvironmentApiKeys()).toEqual({
      DEEPGRAM_API_KEY: 'dg-from-environment-123456',
    })
    expect(await credentials.hasApiKey('deepgram')).toBe(true)
    expect(await credentials.getApiKey('deepgram')).toBe('dg-from-environment-123456')
    await expect(credentials.saveApiKey('deepgram', 'override-attempt-123456')).rejects.toThrow(
      /environment variable/i,
    )
    await expect(credentials.deleteApiKey('deepgram')).rejects.toThrow(/environment variable/i)

    await credentials.saveApiKey('openrouter', 'or-json-key-1234567890')
    expect(await credentials.getApiKey('openrouter')).toBe('or-json-key-1234567890')
    const stored = JSON.parse(await readFile(join(dir, 'credentials.json'), 'utf8')) as {
      deepgramApiKey: string
      openRouterApiKey: string
    }
    expect(stored.deepgramApiKey).toBe('')
    expect(stored.openRouterApiKey).toBe('or-json-key-1234567890')

    const files = await readdir(dir)
    expect(files.some((name) => name.endsWith('.bin'))).toBe(false)

    await credentials.deleteApiKey('openrouter')
    expect(await credentials.getApiKey('openrouter')).toBeNull()
    expect(await readdir(dir)).not.toContain('credentials.json')
  })
})
