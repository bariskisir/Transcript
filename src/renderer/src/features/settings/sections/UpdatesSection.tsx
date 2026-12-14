import type { AppSettingsPatch } from '@shared/types'
import { Download, ExternalLink, RefreshCw } from 'lucide-react'
import { useDesktopCommands } from '@renderer/hooks/useDesktopCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { AlertBanner, ProgressBar, SettingLabel, Tag } from '@renderer/ui/Feedback'
import { Switch } from '@renderer/ui/Switch'
import styles from '../SettingsPage.module.css'

interface UpdatesSectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const UpdatesSection = ({ onSettingsChange }: UpdatesSectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const update = useAppSelector((state) => state.update)
  const version = useAppSelector((state) => state.version)
  const desktop = useDesktopCommands()
  const { t } = useTranslation()

  const isChecking = update.state === 'checking'
  const isDownloading = update.state === 'downloading'

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.updates')}</h1>
          <p>{t('settings.checkUpdatesOnStartupDescription')}</p>
        </div>
        <div className={styles.pageHeaderActions}>
          <Tag>{t('settings.version', { version })}</Tag>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.updates')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.checkUpdatesOnStartup')}
              description={t('settings.checkUpdatesOnStartupDescription')}
            />
            <Switch
              checked={settings.autoUpdate}
              ariaLabel={t('settings.checkUpdatesOnStartup')}
              onChange={(autoUpdate) => void onSettingsChange({ autoUpdate })}
            />
          </div>

          <div className={`${styles.row} ${!settings.autoUpdate ? styles.rowDisabled : ''}`}>
            <SettingLabel
              title={t('settings.unattendedUpdates')}
              description={t('settings.unattendedUpdatesDescription')}
            />
            <Switch
              checked={settings.unattendedUpdates}
              disabled={!settings.autoUpdate}
              ariaLabel={t('settings.unattendedUpdates')}
              onChange={(unattendedUpdates) => void onSettingsChange({ unattendedUpdates })}
            />
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.updates')}
              description={
                update.state === 'checking'
                  ? t('settings.checking')
                  : update.state === 'up-to-date'
                    ? t('settings.upToDate')
                    : update.state === 'available'
                      ? t('settings.updateAvailable', { version: update.version })
                      : update.state === 'downloading'
                        ? t('settings.downloading', { percent: Math.round(update.percent ?? 0) })
                        : update.state === 'downloaded'
                          ? t('settings.readyToInstall', { version: update.version })
                          : update.state === 'error'
                            ? (update.message ?? t('settings.updateError'))
                            : t('settings.version', { version })
              }
            />
            <div className={styles.control}>
              {update.state === 'downloaded' ? (
                <Button
                  variant="primary"
                  icon={<Download size={14} />}
                  onClick={() => void desktop.installUpdate()}
                >
                  {t('settings.installNow')}
                </Button>
              ) : update.state === 'available' && update.pageUrl ? (
                <Button
                  variant="primary"
                  icon={<ExternalLink size={14} />}
                  onClick={() => {
                    if (update.pageUrl) void desktop.openExternal(update.pageUrl)
                  }}
                >
                  {t('settings.openDownloadPage')}
                </Button>
              ) : (
                <Button
                  loading={isChecking || isDownloading}
                  icon={<RefreshCw size={14} />}
                  onClick={() => void desktop.checkForUpdates()}
                >
                  {t('settings.checkUpdates')}
                </Button>
              )}
            </div>
          </div>

          {isDownloading && (
            <div className={styles.updateStatusRow}>
              <ProgressBar percent={update.percent ?? 0} />
            </div>
          )}

          {update.state === 'error' && (
            <div className={styles.bannerRow}>
              <AlertBanner tone="error">{update.message ?? t('settings.updateError')}</AlertBanner>
            </div>
          )}

          {update.releaseNotes && (
            <div className={styles.updateStatusRow}>
              <SettingLabel title={t('settings.releaseNotes')} />
              <div className={styles.releaseNotes}>{update.releaseNotes}</div>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
