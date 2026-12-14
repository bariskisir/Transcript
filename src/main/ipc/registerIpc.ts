import { writeFile } from 'node:fs/promises'
import { APP_AUTHOR_URL } from '@shared/appInfo'
import {
  AUDIO_SOURCES,
  LOG_LEVELS,
  SESSION_FORMATS,
  SIDEBAR_WIDTH_LIMITS,
  WINDOW_OPACITY_LIMITS,
} from '@shared/constants'
import { IpcChannel } from '@shared/ipc'
import {
  getActiveTranscriptionLanguage,
  REMOTE_TRANSCRIPTION_PROVIDERS,
} from '@shared/transcription'
import { TRANSLATION_PROVIDERS, TRANSLATION_TARGET_LANGUAGES } from '@shared/translation'
import type {
  BootstrapPayload,
  DesktopPlatform,
  StartSessionRequest,
  UpdateStateEvent,
} from '@shared/types'
import { app, type BrowserWindow, dialog, ipcMain, shell, type WebContents } from 'electron'
import { z } from 'zod'
import type { CredentialStore } from '../credentials/CredentialStore'
import type { Logger } from '../logging/Logger'
import { renderSession } from '../sessions/SessionExporter'
import type { SessionStore } from '../sessions/SessionStore'
import type { TranscriptCoordinator } from '../sessions/TranscriptCoordinator'
import { reconcileDeepgramSettings } from '../transcription/deepgram/DeepgramCatalogClient'
import { settingsPatchSchema, settingsSchema } from '../settings/SettingsSchema'
import type { SettingsStore } from '../settings/SettingsStore'
import type { DeepgramAccountClient } from '../transcription/deepgram/DeepgramAccountClient'
import type { DeepgramCatalogClient } from '../transcription/deepgram/DeepgramCatalogClient'
import type { LocalModelManager } from '../transcription/local/LocalModelManager'
import type { OpenRouterAccountClient } from '../transcription/openrouter/OpenRouterAccountClient'
import type { OpenRouterCatalogClient } from '../transcription/openrouter/OpenRouterCatalogClient'
import type { TrayManager } from '../tray/TrayManager'
import type { UpdateService } from '../updates/UpdateService'
import type { WindowManager } from '../window/WindowManager'

const startSchema = z.object({
  settings: settingsSchema,
  sessionId: z.uuid().optional(),
  title: z.string().trim().min(1).max(200).optional(),
})
const audioSchema = z.object({
  source: z.enum(AUDIO_SOURCES),
  samples: z.instanceof(Uint8Array).refine((value) => value.byteLength <= 256_000),
})
const sessionIdSchema = z.uuid()
const sessionLanguageSchema = z.string().trim().min(1).max(24)
const sessionRenameSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(200),
})
const formatSchema = z.enum(SESSION_FORMATS)
const dialogTitleSchema = z.string().trim().min(1).max(120)
const apiKeySchema = z.string().trim().min(20).max(512)
const transcriptionProviderSchema = z.enum(REMOTE_TRANSCRIPTION_PROVIDERS)
const translationProviderSchema = z.enum(TRANSLATION_PROVIDERS)
const translationTargetSchema = z.enum(TRANSLATION_TARGET_LANGUAGES)
const localModelIdSchema = z.string().trim().min(1).max(512)
const rendererLogSchema = z.object({
  level: z.enum(LOG_LEVELS),
  module: z.string().trim().min(1).max(100),
  message: z.string().trim().min(1).max(1_000),
  details: z.string().max(8_000).optional(),
})
const sidebarStateSchema = z.object({
  open: z.boolean(),
  compact: z.boolean(),
  width: z.number().int().min(SIDEBAR_WIDTH_LIMITS.min).max(SIDEBAR_WIDTH_LIMITS.max).optional(),
})

const TRUSTED_EXTERNAL_ORIGINS = new Set([
  'https://deepgram.com',
  'https://console.deepgram.com',
  'https://developers.deepgram.com',
  'https://openrouter.ai',
  'https://github.com',
  'https://translate.google.com',
  'https://www.bing.com',
  APP_AUTHOR_URL,
])

const toDesktopPlatform = (platform: NodeJS.Platform): DesktopPlatform => {
  if (platform === 'darwin' || platform === 'linux') return platform
  return 'win32'
}

export interface IpcServices {
  settingsStore: SettingsStore
  sessionStore: SessionStore
  credentials: CredentialStore
  deepgramAccount: DeepgramAccountClient
  deepgramCatalog: DeepgramCatalogClient
  openRouterAccount: OpenRouterAccountClient
  openRouterCatalog: OpenRouterCatalogClient
  localModels: LocalModelManager
  transcript: TranscriptCoordinator
  tray: TrayManager
  updater: UpdateService
  logger: Logger
  windowManager: WindowManager
}

export const removeIpcHandlers = (): void => {
  Object.values(IpcChannel).forEach((channel) => {
    ipcMain.removeHandler(channel)
  })
  ipcMain.removeAllListeners(IpcChannel.AudioChunk)
  ipcMain.removeAllListeners(IpcChannel.LogWrite)
}

export const registerIpc = (window: BrowserWindow, services: IpcServices): void => {
  removeIpcHandlers()

  const assertSender = (sender: WebContents): void => {
    if (sender.id !== window.webContents.id) throw new Error('Untrusted IPC sender.')
  }

  const send = <T>(channel: IpcChannel, payload: T): void => {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }

  services.updater.initialize((event: UpdateStateEvent) => send(IpcChannel.UpdateState, event))
  window.on('maximize', () => send(IpcChannel.WindowMaximizedChanged, true))
  window.on('unmaximize', () => send(IpcChannel.WindowMaximizedChanged, false))

  ipcMain.handle(IpcChannel.AppBootstrap, async (event): Promise<BootstrapPayload> => {
    assertSender(event.sender)
    const [
      loadedSettings,
      initialSessions,
      hasDeepgramApiKey,
      hasOpenRouterApiKey,
      deepgramModels,
      openRouterModels,
      localModels,
    ] = await Promise.all([
      services.settingsStore.loadSettings(),
      services.sessionStore.listSessions(),
      services.credentials.hasApiKey('deepgram'),
      services.credentials.hasApiKey('openrouter'),
      services.deepgramCatalog.getModels(),
      services.openRouterCatalog.getModels(),
      services.localModels.getModels(),
    ])
    const reconciledDeepgram = reconcileDeepgramSettings(
      loadedSettings.transcriptionProviderSettings.deepgram,
      deepgramModels,
    )
    const settings =
      JSON.stringify(reconciledDeepgram) ===
      JSON.stringify(loadedSettings.transcriptionProviderSettings.deepgram)
        ? loadedSettings
        : await services.settingsStore.updateSettings({
            transcriptionProviderSettings: { deepgram: reconciledDeepgram },
          })
    if (process.platform === 'linux') {
      settings.showTrayIcon = false
      settings.minimizeToTrayOnClose = false
      settings.startMinimized = false
      settings.showTaskbar = true
    }
    window.setAlwaysOnTop(settings.alwaysOnTop)
    window.webContents.setZoomFactor(settings.pageZoom)
    window.setContentProtection(settings.contentProtection)
    window.setOpacity(settings.windowOpacity)
    window.setSkipTaskbar(!settings.showTaskbar)
    if (initialSessions.length === 0) {
      const providerSettings =
        settings.transcriptionProviderSettings[settings.transcriptionProvider]
      await services.sessionStore.createSession(
        getActiveTranscriptionLanguage(providerSettings) || settings.uiLanguage,
      )
    }
    const sessions =
      initialSessions.length === 0 ? await services.sessionStore.listSessions() : initialSessions
    const firstSession = sessions[0]
    if (!firstSession) throw new Error('Session workspace could not be initialized.')

    return {
      settings,
      sessions,
      currentSession: await services.sessionStore.getSession(firstSession.id),
      hasApiKeys: { deepgram: hasDeepgramApiKey, openrouter: hasOpenRouterApiKey },
      environmentApiKeys: services.credentials.getEnvironmentApiKeys(),
      deepgramModels,
      openRouterModels,
      localModels,
      localEngineState: services.localModels.getEngineState(),
      sidebar: services.windowManager.getSidebarState(),
      platform: toDesktopPlatform(process.platform),
      version: app.getVersion(),
    }
  })

  ipcMain.handle(IpcChannel.SettingsSave, async (event, input: unknown) => {
    assertSender(event.sender)
    const patch = settingsPatchSchema.parse(input)
    if (process.platform === 'linux') {
      delete patch.showTrayIcon
      delete patch.minimizeToTrayOnClose
      delete patch.startMinimized
      delete patch.showTaskbar
    }
    if (patch.microphoneEnabled !== undefined && services.transcript.isRecording()) {
      await services.transcript.setSourceEnabled('microphone', patch.microphoneEnabled)
    }
    const saved = await services.settingsStore.updateSettings(patch)
    window.setAlwaysOnTop(saved.alwaysOnTop)
    window.setContentProtection(saved.contentProtection)
    window.setOpacity(saved.windowOpacity)
    window.setSkipTaskbar(!saved.showTaskbar)
    window.webContents.setZoomFactor(saved.pageZoom)
    services.tray.applySettings(saved)
    services.updater.applySettings(saved)
    services.logger.setLevel(saved.logLevel)
    if (saved.transcriptionProvider === 'local') {
      await services.localModels.initialize()
    } else {
      await services.localModels.unload()
    }
    await services.transcript.applySettings(saved)
    return saved
  })

  ipcMain.handle(
    IpcChannel.CredentialsSave,
    async (event, providerInput: unknown, input: unknown) => {
      assertSender(event.sender)
      const provider = transcriptionProviderSchema.parse(providerInput)
      if (services.credentials.getEnvironmentApiKey(provider)) {
        throw new Error('This API key is managed by an environment variable.')
      }
      const apiKey = apiKeySchema.parse(input)
      const balance =
        provider === 'deepgram'
          ? await services.deepgramAccount.verifyAndGetBalance(apiKey)
          : await services.openRouterAccount.verifyAndGetBalance(apiKey)
      await services.credentials.saveApiKey(provider, apiKey)
      return balance
    },
  )

  ipcMain.handle(IpcChannel.CredentialsGet, async (event, providerInput: unknown) => {
    assertSender(event.sender)
    return services.credentials.getApiKey(transcriptionProviderSchema.parse(providerInput))
  })

  ipcMain.handle(IpcChannel.CredentialsDelete, async (event, providerInput: unknown) => {
    assertSender(event.sender)
    await services.credentials.deleteApiKey(transcriptionProviderSchema.parse(providerInput))
  })

  ipcMain.handle(IpcChannel.CredentialsBalance, async (event, providerInput: unknown) => {
    assertSender(event.sender)
    const provider = transcriptionProviderSchema.parse(providerInput)
    const apiKey = await services.credentials.getApiKey(provider)
    if (!apiKey) return []
    return provider === 'deepgram'
      ? services.deepgramAccount.getBalance(apiKey)
      : services.openRouterAccount.getBalance(apiKey)
  })

  ipcMain.handle(IpcChannel.DeepgramModels, async (event) => {
    assertSender(event.sender)
    return services.deepgramCatalog.getModels()
  })

  ipcMain.handle(IpcChannel.OpenRouterModels, async (event) => {
    assertSender(event.sender)
    return services.openRouterCatalog.getModels()
  })

  ipcMain.handle(IpcChannel.LocalModels, async (event) => {
    assertSender(event.sender)
    return services.localModels.getModels()
  })

  ipcMain.handle(IpcChannel.LocalModelsRescan, async (event) => {
    assertSender(event.sender)
    return services.localModels.rescan()
  })

  ipcMain.handle(IpcChannel.LocalModelDownload, async (event, input: unknown) => {
    assertSender(event.sender)
    await services.localModels.download(localModelIdSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.LocalModelDownloadCancel, async (event, input: unknown) => {
    assertSender(event.sender)
    await services.localModels.cancelDownload(localModelIdSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.LocalModelDelete, async (event, input: unknown) => {
    assertSender(event.sender)
    const modelId = localModelIdSchema.parse(input)
    await services.localModels.delete(modelId)
    const settings = await services.settingsStore.loadSettings()
    if (settings.transcriptionProviderSettings.local.modelId !== modelId) return settings
    return services.settingsStore.updateSettings({
      transcriptionProviderSettings: { local: { modelId: '' } },
    })
  })

  ipcMain.handle(IpcChannel.LocalModelSelect, async (event, input: unknown) => {
    assertSender(event.sender)
    const modelId = localModelIdSchema.parse(input)
    await services.localModels.select(modelId)
    const [model, settings] = await Promise.all([
      services.localModels.getModel(modelId),
      services.settingsStore.loadSettings(),
    ])
    if (!model) throw new Error('The selected Local model is no longer available.')
    const currentLanguage = settings.transcriptionProviderSettings.local.language
    const languageSupported =
      (currentLanguage === 'auto' && model.supportsLanguageDetection) ||
      model.languages.includes(currentLanguage)
    const language = languageSupported
      ? currentLanguage
      : (model.languages[0] ?? (model.supportsLanguageDetection ? 'auto' : 'en'))
    return services.settingsStore.updateSettings({
      transcriptionProviderSettings: { local: { modelId, language } },
    })
  })

  ipcMain.handle(IpcChannel.LocalModelEject, async (event) => {
    assertSender(event.sender)
    await services.localModels.unload()
    return services.settingsStore.updateSettings({
      transcriptionProviderSettings: { local: { modelId: '' } },
    })
  })

  ipcMain.handle(IpcChannel.LocalModelsOpenDirectory, async (event) => {
    assertSender(event.sender)
    const error = await shell.openPath(services.localModels.getModelsDirectory())
    if (error) throw new Error(error)
  })

  ipcMain.handle(IpcChannel.SessionStart, async (event, input: unknown) => {
    assertSender(event.sender)
    const parsed = startSchema.parse(input)
    const request: StartSessionRequest = {
      settings: parsed.settings,
      ...(parsed.sessionId ? { sessionId: parsed.sessionId } : {}),
      ...(parsed.title ? { title: parsed.title } : {}),
    }
    if (request.settings.speakerEnabled && process.platform === 'darwin') {
      throw new Error('Speaker loopback capture is not available on macOS.')
    }
    return services.transcript.start(request)
  })

  ipcMain.handle(IpcChannel.SessionStop, async (event) => {
    assertSender(event.sender)
    return services.transcript.stop()
  })

  ipcMain.on(IpcChannel.AudioChunk, (event, input: unknown) => {
    assertSender(event.sender)
    const parsed = audioSchema.safeParse(input)
    if (parsed.success && parsed.data.samples.byteLength > 0) {
      services.transcript.sendAudio(parsed.data.source, parsed.data.samples)
    }
  })

  ipcMain.handle(IpcChannel.SessionCreate, async (event, input: unknown) => {
    assertSender(event.sender)
    return services.sessionStore.createSession(sessionLanguageSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.SessionGet, async (event, input: unknown) => {
    assertSender(event.sender)
    return services.sessionStore.getSession(sessionIdSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.SessionRename, async (event, input: unknown) => {
    assertSender(event.sender)
    const { id, title } = sessionRenameSchema.parse(input)
    return services.sessionStore.renameSession(id, title)
  })

  ipcMain.handle(IpcChannel.SessionDelete, async (event, input: unknown) => {
    assertSender(event.sender)
    return services.sessionStore.deleteSession(sessionIdSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.SessionDeleteAll, async (event, input: unknown) => {
    assertSender(event.sender)
    return services.sessionStore.deleteAllSessions(sessionLanguageSchema.parse(input))
  })

  ipcMain.handle(
    IpcChannel.SessionTranslate,
    async (
      event,
      idInput: unknown,
      enabledInput: unknown,
      providerInput: unknown,
      targetInput: unknown,
    ) => {
      assertSender(event.sender)
      await services.transcript.translateSession(
        sessionIdSchema.parse(idInput),
        z.boolean().parse(enabledInput),
        translationProviderSchema.parse(providerInput),
        translationTargetSchema.parse(targetInput),
      )
    },
  )

  ipcMain.handle(
    IpcChannel.SessionExport,
    async (
      event,
      idInput: unknown,
      formatInput: unknown,
      dialogTitleInput: unknown,
      includeTranslationInput: unknown,
      providerInput: unknown,
      targetInput: unknown,
    ) => {
      assertSender(event.sender)
      const format = formatSchema.parse(formatInput)
      const dialogTitle = dialogTitleSchema.parse(dialogTitleInput)
      const includeTranslation = z.boolean().parse(includeTranslationInput)
      const provider = translationProviderSchema.parse(providerInput)
      const targetLanguage = translationTargetSchema.parse(targetInput)
      const session = await services.sessionStore.getSession(sessionIdSchema.parse(idInput))
      const result = await dialog.showSaveDialog(window, {
        title: dialogTitle,
        defaultPath: `${session.title.replace(/[<>:"/\\|?*]/g, '-')}.${format}`,
        filters: [{ name: format.toUpperCase(), extensions: [format] }],
      })
      if (result.canceled || !result.filePath) return false
      await writeFile(
        result.filePath,
        renderSession(session, format, includeTranslation, provider, targetLanguage),
        'utf8',
      )
      return true
    },
  )

  ipcMain.handle(IpcChannel.WindowAlwaysOnTop, (event, enabled: unknown) => {
    assertSender(event.sender)
    if (typeof enabled !== 'boolean') throw new Error('Invalid window preference.')
    window.setAlwaysOnTop(enabled)
  })

  ipcMain.handle(IpcChannel.WindowSetOpacity, (event, input: unknown) => {
    assertSender(event.sender)
    const opacity = Number(input)
    if (!Number.isFinite(opacity)) throw new Error('Invalid window opacity.')
    const clamped = Math.min(
      WINDOW_OPACITY_LIMITS.max,
      Math.max(WINDOW_OPACITY_LIMITS.min, opacity),
    )
    window.setOpacity(clamped)
    return clamped
  })

  ipcMain.handle(IpcChannel.WindowGetOpacity, (event) => {
    assertSender(event.sender)
    return window.getOpacity()
  })

  ipcMain.handle(IpcChannel.WindowMinimize, (event) => {
    assertSender(event.sender)
    window.minimize()
  })

  ipcMain.handle(IpcChannel.WindowToggleMaximize, (event) => {
    assertSender(event.sender)
    if (window.isMaximized()) {
      window.unmaximize()
      return false
    }
    window.maximize()
    return true
  })

  ipcMain.handle(IpcChannel.WindowClose, (event) => {
    assertSender(event.sender)
    window.close()
  })

  ipcMain.handle(IpcChannel.WindowIsMaximized, (event) => {
    assertSender(event.sender)
    return window.isMaximized()
  })

  ipcMain.handle(IpcChannel.WindowSidebarStateSet, (event, input: unknown) => {
    assertSender(event.sender)
    services.windowManager.setSidebarState(sidebarStateSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.ThemeSet, (event, theme: unknown) => {
    assertSender(event.sender)
    if (theme !== 'light' && theme !== 'dark') throw new Error('Invalid theme.')
    if (process.platform === 'darwin') {
      window.setTitleBarOverlay({
        color: theme === 'dark' ? '#171719' : '#f5f5f5',
        symbolColor: theme === 'dark' ? '#ffffff99' : '#00000099',
        height: 42,
      })
    }
  })

  ipcMain.handle(IpcChannel.ShellOpenExternal, async (event, input: unknown) => {
    assertSender(event.sender)
    if (typeof input !== 'string') throw new Error('Invalid external URL.')
    const url = new URL(input)
    if (!TRUSTED_EXTERNAL_ORIGINS.has(url.origin)) throw new Error('This URL is not allowed.')
    await shell.openExternal(url.toString())
  })

  ipcMain.handle(IpcChannel.LogsOpenDirectory, async (event) => {
    assertSender(event.sender)
    const error = await shell.openPath(services.logger.getLogsDirectory())
    if (error) throw new Error(error)
  })

  ipcMain.on(IpcChannel.LogWrite, (event, input: unknown) => {
    assertSender(event.sender)
    const parsed = rendererLogSchema.safeParse(input)
    if (!parsed.success) return
    services.logger.writeRenderer({
      level: parsed.data.level,
      module: parsed.data.module,
      message: parsed.data.message,
      ...(parsed.data.details === undefined ? {} : { details: parsed.data.details }),
    })
  })

  ipcMain.handle(IpcChannel.UpdatesCheck, async (event) => {
    assertSender(event.sender)
    await services.updater.checkForUpdates()
  })

  ipcMain.handle(IpcChannel.UpdatesInstall, async (event) => {
    assertSender(event.sender)
    await services.transcript.stop()
    await services.updater.quitAndInstall()
  })
}
