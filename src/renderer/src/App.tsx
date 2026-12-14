import { Download, ExternalLink } from 'lucide-react'
import styles from './App.module.css'
import { SettingsPage } from './features/settings/SettingsPage'
import { WorkspacePage } from './features/workspace/WorkspacePage'
import { useAppBootstrap } from './hooks/useAppBootstrap'
import { useDesktopCommands } from './hooks/useDesktopCommands'
import { useSettingsCommands } from './hooks/useSettingsCommands'
import { ThemeProvider } from './hooks/useTheme'
import { useTranslation } from './hooks/useTranslation'
import { Titlebar } from './layout/Titlebar'
import { useAppSelector } from './state/useAppStore'
import { Button } from './ui/Button'
import { ToastProvider } from './ui/Toast'
import logoUrl from '../../../build/icon.svg'

const AppContent = (): React.JSX.Element => {
  useAppBootstrap()
  const initialized = useAppSelector((state) => state.initialized)
  const page = useAppSelector((state) => state.page)
  const update = useAppSelector((state) => state.update)
  const settingsCommands = useSettingsCommands()
  const desktop = useDesktopCommands()
  const { t } = useTranslation()

  if (!initialized) {
    return (
      <div className={styles.loadingScreen}>
        <img className={styles.loadingLogo} src={logoUrl} alt="" />
        <span>{t('common.loading')}</span>
      </div>
    )
  }

  return (
    <div className={styles.shell}>
      <Titlebar onSettingsChange={settingsCommands.saveSettings} />
      <div className={styles.body}>
        {page === 'settings' ? (
          <SettingsPage onSettingsChange={settingsCommands.saveSettings} />
        ) : (
          <WorkspacePage onSettingsChange={settingsCommands.saveSettings} />
        )}
      </div>

      {update.state === 'downloaded' && (
        <div className={styles.updateNotice} role="status">
          <span>{t('settings.readyToInstall', { version: update.version })}</span>
          <Button
            size="sm"
            variant="primary"
            icon={<Download size={13} />}
            onClick={() => void desktop.installUpdate()}
          >
            {t('settings.installNow')}
          </Button>
        </div>
      )}

      {update.state === 'available' && update.pageUrl && (
        <div className={styles.updateNotice} role="status">
          <span>{t('settings.updateAvailable', { version: update.version })}</span>
          <Button
            size="sm"
            variant="primary"
            icon={<ExternalLink size={13} />}
            onClick={() => {
              if (update.pageUrl) void desktop.openExternal(update.pageUrl)
            }}
          >
            {t('settings.openDownloadPage')}
          </Button>
        </div>
      )}
    </div>
  )
}

export const App = (): React.JSX.Element => (
  <ThemeProvider>
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  </ThemeProvider>
)
