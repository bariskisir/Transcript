import { join } from 'node:path'
import { APP_ID, APP_NAME } from '@shared/appInfo'
import { IpcChannel } from '@shared/ipc'
import { app, BrowserWindow, Menu } from 'electron'
import { CredentialStore } from '../credentials/CredentialStore'
import { registerIpc } from '../ipc/registerIpc'
import { Logger } from '../logging/Logger'
import { ensureNodeTrustsSystemCertificates } from '../net/TlsCertificates'
import BingTranslateService from '../services/BingTranslateService'
import GoogleTranslateService from '../services/GoogleTranslateService'
import LegacyDataMigrationService from '../services/LegacyDataMigrationService'
import TranslationProviderService from '../services/TranslationProviderService'
import { SessionStore } from '../sessions/SessionStore'
import { TranscriptCoordinator } from '../sessions/TranscriptCoordinator'
import { SettingsStore } from '../settings/SettingsStore'
import { TelemetryService } from '../telemetry/TelemetryService'
import { DeepgramAccountClient } from '../transcription/deepgram/DeepgramAccountClient'
import { DeepgramCatalogClient } from '../transcription/deepgram/DeepgramCatalogClient'
import { DeepgramEngine } from '../transcription/deepgram/DeepgramEngine'
import { LocalEngine } from '../transcription/local/LocalEngine'
import { LocalModelManager } from '../transcription/local/LocalModelManager'
import { OpenRouterAccountClient } from '../transcription/openrouter/OpenRouterAccountClient'
import { OpenRouterCatalogClient } from '../transcription/openrouter/OpenRouterCatalogClient'
import { OpenRouterEngine } from '../transcription/openrouter/OpenRouterEngine'
import { TranscriptionRegistry } from '../transcription/TranscriptionRegistry'
import { TrayManager } from '../tray/TrayManager'
import { UpdateService } from '../updates/UpdateService'
import { WindowManager } from '../window/WindowManager'
import { configureApplicationPaths } from './ApplicationPaths'

export const runApplication = (): void => {
  app.setName(APP_NAME)
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
  if (process.platform === 'win32') {
    app.setAppUserModelId(app.isPackaged ? APP_ID : APP_NAME)
  }

  const paths = configureApplicationPaths()
  ensureNodeTrustsSystemCertificates()

  const windowManager = new WindowManager(paths.dataRoot)
  const telemetry = new TelemetryService(paths.dataRoot)
  const hasSingleInstanceLock = app.requestSingleInstanceLock()

  let activeTranscript: TranscriptCoordinator | null = null
  let activeLocalModels: LocalModelManager | null = null
  let activeLogger: Logger | null = null
  let activeTray: TrayManager | null = null

  const openApplicationWindow = async (): Promise<void> => {
    const legacyMigration = new LegacyDataMigrationService({
      applicationDataRoot: paths.applicationDataRoot,
      dataRoot: paths.dataRoot,
      logsRoot: paths.logsRoot,
      legacyRoot: paths.legacyRoot,
    })
    await legacyMigration.migrate().catch((error: unknown) => {
      activeLogger?.warn('LegacyMigration', 'Legacy Transcript data could not be migrated.', error)
    })

    const settingsStore = new SettingsStore(paths.dataRoot)
    const sessionStore = new SessionStore(paths.dataRoot)
    await Promise.all([settingsStore.initialize(), sessionStore.initialize()])
    const settings = await settingsStore.loadSettings()

    const logger = new Logger(paths.logsRoot, settings.logLevel)
    activeLogger = logger

    void telemetry
      .trackStartup({
        appName: APP_NAME,
        enabled: settings.telemetryEnabled,
        version: app.getVersion(),
        platform: process.platform,
        locale: settings.uiLanguage,
      })
      .catch((error: unknown) => {
        logger.warn('TelemetryService', 'Startup telemetry could not be sent.', error)
      })

    const credentials = new CredentialStore(join(paths.dataRoot, 'credentials.json'))
    const deepgramAccount = new DeepgramAccountClient()
    const deepgramCatalog = new DeepgramCatalogClient(logger)
    const openRouterAccount = new OpenRouterAccountClient()
    const openRouterCatalog = new OpenRouterCatalogClient(logger)

    const send = <T>(channel: IpcChannel, payload: T): void => {
      windowManager.getMainWindow()?.webContents.send(channel, payload)
    }

    const localModels = new LocalModelManager(
      paths.modelsRoot,
      {
        onOperation: (event) => send(IpcChannel.LocalModelOperation, event),
        onEngineState: (event) => send(IpcChannel.LocalEngineState, event),
        onModelsChanged: (models) => send(IpcChannel.LocalModelsChanged, models),
      },
      logger,
    )
    if (settings.transcriptionProvider === 'local') {
      await localModels.initialize()
    }
    activeLocalModels = localModels

    const transcription = new TranscriptionRegistry({
      deepgram: new DeepgramEngine(logger),
      openrouter: new OpenRouterEngine(logger),
      local: new LocalEngine(localModels, logger),
    })
    const translator = new TranslationProviderService(
      new GoogleTranslateService(),
      new BingTranslateService(),
    )

    const transcript = new TranscriptCoordinator(
      sessionStore,
      credentials,
      transcription,
      translator,
      {
        onState: (event) => send(IpcChannel.SessionState, event),
        onResult: (event) => send(IpcChannel.TranscriptResult, event),
        onTranslation: (event) => send(IpcChannel.TranslationResult, event),
        onError: (event) => send(IpcChannel.AppError, event),
      },
      logger,
    )
    activeTranscript = transcript

    const updater = new UpdateService(logger, undefined, undefined, () => !transcript.isRecording())
    updater.applySettings(settings)

    let closeApproved = false
    await windowManager.createWindow(
      logger,
      (window) => {
        window.setAlwaysOnTop(settings.alwaysOnTop)
        window.setContentProtection(settings.contentProtection)
        window.setOpacity(settings.windowOpacity)
        window.setSkipTaskbar(process.platform === 'linux' ? false : !settings.showTaskbar)
        activeTray?.dispose()
        const tray = new TrayManager(window, settings, logger)
        activeTray = tray
        window.on('close', (event) => {
          if (tray.shouldMinimizeOnClose()) {
            event.preventDefault()
            window.hide()
            return
          }
          if (closeApproved) return
          event.preventDefault()
          void transcript
            .stop()
            .then(() => localModels.unload())
            .catch((error: unknown) =>
              logger.error('Application', 'Session cleanup failed.', error),
            )
            .finally(() => {
              closeApproved = true
              window.close()
            })
        })
        registerIpc(window, {
          settingsStore,
          sessionStore,
          credentials,
          deepgramAccount,
          deepgramCatalog,
          openRouterAccount,
          openRouterCatalog,
          localModels,
          transcript,
          tray,
          updater,
          logger,
          windowManager,
        })
      },
      settings.showTrayIcon && settings.startMinimized,
    )

    const startupLocalModelId = settings.transcriptionProviderSettings.local.modelId
    if (settings.transcriptionProvider === 'local' && startupLocalModelId) {
      const startupModel = await localModels.getModel(startupLocalModelId)
      if (startupModel?.isDownloaded) {
        try {
          await localModels.select(startupLocalModelId)
          logger.info('LocalModel', 'Selected Local model loaded at startup.', {
            modelId: startupLocalModelId,
          })
        } catch (error) {
          logger.error('LocalModel', 'Selected Local model could not be loaded at startup.', error)
        }
      } else {
        logger.warn('LocalModel', 'Selected startup model is not available on disk.', {
          modelId: startupLocalModelId,
        })
      }
    }

    logger.info('Application', 'Transcript desktop started.', {
      version: app.getVersion(),
      platform: process.platform,
    })

    if (settings.autoUpdate && app.isPackaged) {
      void updater.checkForUpdates().catch((error: unknown) => {
        logger.warn('Application', 'Startup update check failed.', error)
      })
    }
  }

  const reopenApplicationWindow = (): void => {
    void openApplicationWindow().catch((error: unknown) => {
      activeLogger?.error('Application', 'Application window could not be reopened.', error)
    })
  }

  process.on('uncaughtException', (error) =>
    activeLogger?.error('Application', 'Uncaught exception.', error),
  )
  process.on('unhandledRejection', (error) =>
    activeLogger?.error('Application', 'Unhandled rejection.', error),
  )

  if (!hasSingleInstanceLock) {
    app.quit()
    return
  }

  app.on('second-instance', () => {
    const window = windowManager.getMainWindow()
    if (!window) return
    window.show()
    if (window.isMinimized()) window.restore()
    window.focus()
  })

  void app
    .whenReady()
    .then(async () => {
      await openApplicationWindow()
      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) reopenApplicationWindow()
      })
    })
    .catch((error: unknown) => {
      activeLogger?.error('Application', 'Application initialization failed.', error)
      app.quit()
    })

  app.on('before-quit', () => {
    activeTray?.prepareToQuit()
    void activeTranscript
      ?.stop()
      .then(() => activeLocalModels?.unload())
      .catch((error: unknown) => {
        activeLogger?.error('Application', 'Session cleanup failed before quit.', error)
      })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
