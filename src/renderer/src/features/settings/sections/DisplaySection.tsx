import { WINDOW_OPACITY_LIMITS } from '@shared/constants'
import type { AppSettingsPatch } from '@shared/types'
import { useEffect, useState } from 'react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { SettingLabel } from '@renderer/ui/Feedback'
import { Slider } from '@renderer/ui/Slider'
import { Switch } from '@renderer/ui/Switch'
import styles from '../SettingsPage.module.css'

interface DisplaySectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const DisplaySection = ({ onSettingsChange }: DisplaySectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const { t } = useTranslation()
  const [opacity, setOpacity] = useState(settings.windowOpacity)

  useEffect(() => {
    setOpacity(settings.windowOpacity)
  }, [settings.windowOpacity])

  const previewOpacity = (next: number): void => {
    setOpacity(next)
    void window.app.setWindowOpacity(next).catch(() => undefined)
  }

  const commitOpacity = (next: number): void => {
    const quantized = Math.round(next / WINDOW_OPACITY_LIMITS.step) * WINDOW_OPACITY_LIMITS.step
    void onSettingsChange({ windowOpacity: Number(quantized.toFixed(2)) })
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.display')}</h1>
          <p>{t('settings.contentProtectionDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.windowSection')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.alwaysOnTop')}
              description={t('settings.alwaysOnTopDescription')}
            />
            <Switch
              checked={settings.alwaysOnTop}
              ariaLabel={t('settings.alwaysOnTop')}
              onChange={(alwaysOnTop) => void onSettingsChange({ alwaysOnTop })}
            />
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.contentProtection')}
              description={t('settings.contentProtectionDescription')}
            />
            <Switch
              checked={settings.contentProtection}
              ariaLabel={t('settings.contentProtection')}
              onChange={(contentProtection) => void onSettingsChange({ contentProtection })}
            />
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.windowOpacity')}
              description={t('settings.windowOpacityDescription')}
            />
            <div className={styles.control}>
              <Slider
                className={styles.sliderControl}
                value={opacity}
                min={WINDOW_OPACITY_LIMITS.min}
                max={WINDOW_OPACITY_LIMITS.max}
                step={WINDOW_OPACITY_LIMITS.step}
                ariaLabel={t('settings.windowOpacity')}
                formatValue={(value) => `${Math.round(value * 100)}%`}
                onChange={previewOpacity}
                onCommit={commitOpacity}
              />
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
