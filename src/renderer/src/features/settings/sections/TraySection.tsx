import type { AppSettingsPatch, TrayIconPreset } from '@shared/types'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { AlertBanner, SettingLabel } from '@renderer/ui/Feedback'
import { SegmentedControl } from '@renderer/ui/SegmentedControl'
import { Switch } from '@renderer/ui/Switch'
import styles from '../SettingsPage.module.css'

interface TraySectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const TraySection = ({ onSettingsChange }: TraySectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const platform = useAppSelector((state) => state.platform)
  const { t } = useTranslation()
  const trayUnavailable = platform === 'linux'

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.tray')}</h1>
          <p>{t('settings.showTrayIconDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.traySection')}</h2>
          {trayUnavailable && (
            <span className={styles.groupHint}>{t('settings.trayUnavailable')}</span>
          )}
        </div>
        <div className={styles.card}>
          {trayUnavailable && (
            <div className={styles.bannerRow}>
              <AlertBanner tone="info">{t('settings.trayUnavailable')}</AlertBanner>
            </div>
          )}

          <div className={`${styles.row} ${trayUnavailable ? styles.rowDisabled : ''}`}>
            <SettingLabel
              title={t('settings.showTaskbar')}
              description={t('settings.showTaskbarDescription')}
            />
            <Switch
              checked={settings.showTaskbar}
              disabled={trayUnavailable}
              ariaLabel={t('settings.showTaskbar')}
              onChange={(showTaskbar) => void onSettingsChange({ showTaskbar })}
            />
          </div>

          <div className={`${styles.row} ${trayUnavailable ? styles.rowDisabled : ''}`}>
            <SettingLabel
              title={t('settings.showTrayIcon')}
              description={t('settings.showTrayIconDescription')}
            />
            <Switch
              checked={settings.showTrayIcon}
              disabled={trayUnavailable}
              ariaLabel={t('settings.showTrayIcon')}
              onChange={(showTrayIcon) =>
                void onSettingsChange({
                  showTrayIcon,
                  ...(!showTrayIcon ? { minimizeToTrayOnClose: false, startMinimized: false } : {}),
                })
              }
            />
          </div>

          <div
            className={`${styles.row} ${trayUnavailable || !settings.showTrayIcon ? styles.rowDisabled : ''}`}
          >
            <SettingLabel
              title={t('settings.trayIcon')}
              description={t('settings.trayIconDescription')}
            />
            <div className={styles.control}>
              <SegmentedControl<TrayIconPreset>
                value={settings.trayIcon}
                disabled={trayUnavailable || !settings.showTrayIcon}
                options={[
                  { value: 'default', label: t('settings.trayIconDefault') },
                  { value: 'bluetooth', label: t('settings.trayIconBluetooth') },
                  { value: 'weather', label: t('settings.trayIconWeather') },
                ]}
                onChange={(trayIcon) => void onSettingsChange({ trayIcon })}
              />
            </div>
          </div>

          <div
            className={`${styles.row} ${trayUnavailable || !settings.showTrayIcon ? styles.rowDisabled : ''}`}
          >
            <SettingLabel
              title={t('settings.minimizeToTrayOnClose')}
              description={t('settings.minimizeToTrayOnCloseDescription')}
            />
            <Switch
              checked={settings.minimizeToTrayOnClose}
              disabled={trayUnavailable || !settings.showTrayIcon}
              ariaLabel={t('settings.minimizeToTrayOnClose')}
              onChange={(minimizeToTrayOnClose) => void onSettingsChange({ minimizeToTrayOnClose })}
            />
          </div>

          <div
            className={`${styles.row} ${trayUnavailable || !settings.showTrayIcon ? styles.rowDisabled : ''}`}
          >
            <SettingLabel
              title={t('settings.startMinimized')}
              description={t('settings.startMinimizedDescription')}
            />
            <Switch
              checked={settings.startMinimized}
              disabled={trayUnavailable || !settings.showTrayIcon}
              ariaLabel={t('settings.startMinimized')}
              onChange={(startMinimized) => void onSettingsChange({ startMinimized })}
            />
          </div>
        </div>
      </section>
    </>
  )
}
