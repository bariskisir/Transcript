import type { AppSettingsPatch } from '@shared/types'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { SettingLabel } from '@renderer/ui/Feedback'
import { Switch } from '@renderer/ui/Switch'
import styles from '../SettingsPage.module.css'

interface TelemetrySectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const TelemetrySection = ({
  onSettingsChange,
}: TelemetrySectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const { t } = useTranslation()

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.telemetry')}</h1>
          <p>{t('settings.telemetryDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.telemetry')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.telemetryCollection')}
              description={t('settings.telemetryDescription')}
            />
            <Switch
              checked={settings.telemetryEnabled}
              ariaLabel={t('settings.telemetryCollection')}
              onChange={(telemetryEnabled) => void onSettingsChange({ telemetryEnabled })}
            />
          </div>
        </div>
      </section>
    </>
  )
}
