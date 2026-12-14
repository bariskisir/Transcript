import { LOG_LEVELS } from '@shared/constants'
import type { AppSettingsPatch, LogLevel } from '@shared/types'
import { FolderOpen } from 'lucide-react'
import { useDesktopCommands } from '@renderer/hooks/useDesktopCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { SettingLabel } from '@renderer/ui/Feedback'
import { SelectField } from '@renderer/ui/SelectField'
import styles from '../SettingsPage.module.css'

interface LoggingSectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const LoggingSection = ({ onSettingsChange }: LoggingSectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const desktop = useDesktopCommands()
  const { t } = useTranslation()

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.logging')}</h1>
          <p>{t('settings.logLevelDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.logging')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.logLevel')}
              description={t('settings.logLevelDescription')}
            />
            <div className={styles.control}>
              <SelectField<LogLevel>
                className={styles.compactControl}
                value={settings.logLevel}
                ariaLabel={t('settings.logLevel')}
                options={LOG_LEVELS.map((level) => ({
                  value: level,
                  label: t(`settings.logLevels.${level}`),
                }))}
                onChange={(logLevel) => void onSettingsChange({ logLevel })}
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.logFiles')}
              description={t('settings.logFilesDescription')}
            />
            <div className={styles.control}>
              <Button
                icon={<FolderOpen size={14} />}
                onClick={() => void desktop.openLogsDirectory()}
              >
                {t('settings.openLogs')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
