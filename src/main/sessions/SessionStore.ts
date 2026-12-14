import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AUDIO_SOURCES } from '@shared/constants'
import { TRANSLATION_PROVIDERS, TRANSLATION_TARGET_LANGUAGES } from '@shared/translation'
import type {
  DeleteSessionResult,
  SessionDocument,
  SessionSummary,
  TranscriptSegment,
  TranslationSegment,
} from '@shared/types'
import { z } from 'zod'

const segmentSchema = z.object({
  id: z.uuid(),
  source: z.enum(AUDIO_SOURCES),
  text: z.string(),
  confidence: z.number().min(0).max(1),
  createdAt: z.iso.datetime(),
  offsetMs: z.number().nonnegative(),
})

const translationSchema = z
  .object({
    id: z.uuid(),
    provider: z.enum(TRANSLATION_PROVIDERS),
    sourceText: z.string().trim().min(1).max(20_000),
    text: z.string().trim().min(1).max(20_000),
    sourceLanguage: z.string().trim().min(1).max(24),
    targetLanguage: z.enum(TRANSLATION_TARGET_LANGUAGES),
    sourceSegmentIds: z.array(z.uuid()).min(1).max(200),
    sourceStartIndex: z.number().int().nonnegative(),
    sourceEndIndex: z.number().int().positive(),
    createdAt: z.iso.datetime(),
  })
  .refine((translation) => translation.sourceEndIndex > translation.sourceStartIndex, {
    path: ['sourceEndIndex'],
    message: 'Translation source range must have a positive length.',
  })

const sessionSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(200),
  isDefaultTitle: z.boolean(),
  language: z.string().min(1).max(24),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  durationMs: z.number().nonnegative(),
  segments: z.array(segmentSchema),
  translations: z.array(translationSchema).default([]),
})

const DEFAULT_SESSION_TITLE = 'New Session'
const LEGACY_DEFAULT_TITLE_PATTERN = /^\d{4}-\d{2}-\d{2}\s*(?:\u00b7|\.|T)\s*\d{2}:\d{2}$/

const migrateSession = (input: unknown): unknown => {
  if (!input || typeof input !== 'object') return input
  const session = input as Record<string, unknown>
  if (!Array.isArray(session.segments)) return input
  const segments = session.segments as unknown[]
  const hasLegacyDefaultTitle =
    typeof session.title === 'string' &&
    (session.title === DEFAULT_SESSION_TITLE || LEGACY_DEFAULT_TITLE_PATTERN.test(session.title))
  const isDefaultTitle =
    typeof session.isDefaultTitle === 'boolean' ? session.isDefaultTitle : hasLegacyDefaultTitle
  return {
    ...session,
    title:
      isDefaultTitle &&
      typeof session.title === 'string' &&
      LEGACY_DEFAULT_TITLE_PATTERN.test(session.title)
        ? DEFAULT_SESSION_TITLE
        : session.title,
    isDefaultTitle,
    translations: Array.isArray(session.translations)
      ? session.translations.map((translation): unknown => {
          if (!translation || typeof translation !== 'object') return translation
          const value = translation as Record<string, unknown>
          return { provider: 'google', ...value }
        })
      : [],
    segments: segments.map((segment): unknown => {
      if (!segment || typeof segment !== 'object') return segment
      const value = segment as Record<string, unknown>
      return value.source === 'system' ? { ...value, source: 'speaker' } : value
    }),
  }
}

const assertSessionId = (id: string): void => {
  if (!z.uuid().safeParse(id).success) throw new Error('Invalid session identifier.')
}

export class SessionStore {
  private readonly sessionsPath: string
  private readonly legacySessionsPath: string
  private readonly fileOperationTails = new Map<string, Promise<void>>()

  public constructor(rootPath: string) {
    this.sessionsPath = join(rootPath, 'sessions')
    this.legacySessionsPath = join(rootPath, 'transcripts')
  }

  public async initialize(): Promise<void> {
    await mkdir(this.sessionsPath, { recursive: true })
    await this.migrateLegacySessions()
    await this.removeObsoleteTemporaryFiles(this.sessionsPath)
  }

  public async createSession(language: string, title?: string): Promise<SessionDocument> {
    const now = new Date()
    const normalizedTitle = title?.trim().slice(0, 200)
    const session: SessionDocument = {
      id: randomUUID(),
      title: normalizedTitle || DEFAULT_SESSION_TITLE,
      isDefaultTitle: !normalizedTitle,
      language,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      durationMs: 0,
      segments: [],
      translations: [],
    }
    await this.writeSession(session)
    return session
  }

  public async appendSegment(id: string, segment: TranscriptSegment): Promise<void> {
    await this.appendSegments(id, [segment])
  }

  public async appendSegments(id: string, segments: TranscriptSegment[]): Promise<void> {
    if (segments.length === 0) return
    const validatedSegments = segments.map((segment) => segmentSchema.parse(segment))
    await this.updateSession(id, (session) => {
      session.segments.push(...validatedSegments)
      session.updatedAt = new Date().toISOString()
    })
  }

  public async appendTranslation(id: string, translation: TranslationSegment): Promise<void> {
    const validated = translationSchema.parse(translation)
    await this.updateSession(id, (session) => {
      session.translations.push(validated)
      session.updatedAt = new Date().toISOString()
    })
  }

  public async replaceTranslations(
    id: string,
    translations: TranslationSegment[],
  ): Promise<SessionDocument> {
    const validated = translations.map((translation) => translationSchema.parse(translation))
    return this.updateSession(id, (session) => {
      session.translations = validated
      session.updatedAt = new Date().toISOString()
    })
  }

  public async updateSessionLanguage(id: string, language: string): Promise<SessionDocument> {
    return this.updateSession(id, (session) => {
      session.language = language
      session.updatedAt = new Date().toISOString()
    })
  }

  public async finishSession(id: string, durationMs: number): Promise<SessionDocument> {
    return this.updateSession(id, (session) => {
      session.durationMs = Math.max(0, Math.round(durationMs))
      session.updatedAt = new Date().toISOString()
    })
  }

  public async getSession(id: string): Promise<SessionDocument> {
    assertSessionId(id)
    const filePath = this.sessionPath(id)
    return this.withFileLock(filePath, () => this.readSessionUnlocked(filePath))
  }

  public async listSessions(): Promise<SessionSummary[]> {
    const entries = await readdir(this.sessionsPath, { withFileTypes: true })
    const documents = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
        .map((entry) => this.tryReadSession(join(this.sessionsPath, entry.name))),
    )
    return documents
      .filter((document): document is SessionDocument => document !== null)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((document) => ({
        id: document.id,
        title: document.title,
        isDefaultTitle: document.isDefaultTitle,
        language: document.language,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        durationMs: document.durationMs,
        segmentCount: document.segments.length,
        preview: document.segments
          .map((segment) => segment.text)
          .join(' ')
          .slice(0, 140),
      }))
  }

  public async renameSession(id: string, title: string): Promise<SessionDocument> {
    const normalizedTitle = title.trim().slice(0, 200)
    if (!normalizedTitle) throw new Error('Session title cannot be empty.')
    return this.updateSession(id, (session) => {
      session.title = normalizedTitle
      session.isDefaultTitle = false
      session.updatedAt = new Date().toISOString()
    })
  }

  public async deleteAllSessions(language: string): Promise<SessionSummary[]> {
    return this.withFileLock(this.sessionsPath, async () => {
      const entries = await readdir(this.sessionsPath, { withFileTypes: true })
      await Promise.allSettled(
        entries
          .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
          .map((entry) =>
            this.withFileLock(join(this.sessionsPath, entry.name), async () => {
              try {
                await unlink(join(this.sessionsPath, entry.name))
              } catch (error) {
                if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
              }
            }),
          ),
      )
      await this.createSession(language)
      return this.listSessions()
    })
  }

  public async deleteSession(id: string): Promise<DeleteSessionResult> {
    assertSessionId(id)
    return this.withFileLock(this.sessionsPath, () => this.deleteSessionUnlocked(id))
  }

  private async deleteSessionUnlocked(id: string): Promise<DeleteSessionResult> {
    const sessions = await this.listSessions()
    const target = sessions.find((session) => session.id === id)
    if (!target) return { deleted: false }
    if (sessions.length === 1 && target.segmentCount === 0) return { deleted: false }

    const replacement =
      sessions.length === 1 ? await this.createSession(target.language) : undefined
    const filePath = this.sessionPath(id)
    try {
      await this.withFileLock(filePath, () => unlink(filePath))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        if (replacement) await unlink(this.sessionPath(replacement.id)).catch(() => undefined)
        throw error
      }
    }
    return replacement ? { deleted: true, replacement } : { deleted: true }
  }

  private async tryReadSession(filePath: string): Promise<SessionDocument | null> {
    try {
      return await this.withFileLock(filePath, () => this.readSessionUnlocked(filePath))
    } catch {
      return null
    }
  }

  private async updateSession(
    id: string,
    update: (session: SessionDocument) => void,
  ): Promise<SessionDocument> {
    assertSessionId(id)
    const filePath = this.sessionPath(id)
    return this.withFileLock(filePath, async () => {
      const session = await this.readSessionUnlocked(filePath)
      update(session)
      const validated = sessionSchema.parse(session)
      await this.writeJsonUnlocked(filePath, validated)
      return validated
    })
  }

  private async writeSession(session: SessionDocument): Promise<void> {
    const validated = sessionSchema.parse(session)
    await this.withFileLock(this.sessionPath(validated.id), () =>
      this.writeJsonUnlocked(this.sessionPath(validated.id), validated),
    )
  }

  private async readSessionUnlocked(filePath: string): Promise<SessionDocument> {
    const value: unknown = JSON.parse(await readFile(filePath, 'utf8'))
    return sessionSchema.parse(migrateSession(value))
  }

  private sessionPath(id: string): string {
    return join(this.sessionsPath, `${id}.json`)
  }

  private async migrateLegacySessions(): Promise<void> {
    let entries: string[]
    try {
      entries = (await readdir(this.legacySessionsPath)).filter((name) => name.endsWith('.json'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw error
    }
    for (const name of entries) {
      const destination = join(this.sessionsPath, name)
      try {
        await copyFile(join(this.legacySessionsPath, name), destination)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      }
    }
  }

  private async writeJsonUnlocked(filePath: string, value: unknown): Promise<void> {
    await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  }

  private async withFileLock<T>(filePath: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.fileOperationTails.get(filePath) ?? Promise.resolve()
    let release = (): void => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const tail = previous.catch(() => undefined).then(() => gate)
    this.fileOperationTails.set(filePath, tail)
    await previous.catch(() => undefined)
    try {
      return await operation()
    } finally {
      release()
      if (this.fileOperationTails.get(filePath) === tail) this.fileOperationTails.delete(filePath)
    }
  }

  private async removeObsoleteTemporaryFiles(directoryPath: string): Promise<void> {
    const entries = await readdir(directoryPath, { withFileTypes: true })
    await Promise.allSettled(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.tmp'))
        .map((entry) => unlink(join(directoryPath, entry.name))),
    )
  }
}
