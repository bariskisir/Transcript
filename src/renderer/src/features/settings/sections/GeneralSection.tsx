import { ACCENT_COLORS, APP_LOCALES, PAGE_ZOOM_LIMITS, TIME_FORMATS } from '@shared/constants'
import type { AccentColor, AppLocale, AppSettingsPatch, ThemeMode, TimeFormat } from '@shared/types'
import { Check, Minus, Monitor, Moon, Plus, RotateCcw, Sun } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { SettingLabel, Tooltip } from '@renderer/ui/Feedback'
import { SegmentedControl } from '@renderer/ui/SegmentedControl'
import { SelectField } from '@renderer/ui/SelectField'
import styles from '../SettingsPage.module.css'

interface GeneralSectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

const ACCENT_SWATCH_COLORS: Record<AccentColor, string> = {
  default: '#5f57e6',
  orange: '#e95420',
  bark: '#787859',
  sage: '#657b69',
  olive: '#4b8501',
  viridian: '#03875b',
  'prussian-green': '#308280',
  blue: '#0073e5',
  purple: '#8b5cf6',
  magenta: '#b34cb3',
  red: '#da3450',
}

const ACCENT_LABEL_KEYS: Record<
  AccentColor,
  | 'settings.accentColors.default'
  | 'settings.accentColors.orange'
  | 'settings.accentColors.bark'
  | 'settings.accentColors.sage'
  | 'settings.accentColors.olive'
  | 'settings.accentColors.viridian'
  | 'settings.accentColors.prussianGreen'
  | 'settings.accentColors.blue'
  | 'settings.accentColors.purple'
  | 'settings.accentColors.magenta'
  | 'settings.accentColors.red'
> = {
  default: 'settings.accentColors.default',
  orange: 'settings.accentColors.orange',
  bark: 'settings.accentColors.bark',
  sage: 'settings.accentColors.sage',
  olive: 'settings.accentColors.olive',
  viridian: 'settings.accentColors.viridian',
  'prussian-green': 'settings.accentColors.prussianGreen',
  blue: 'settings.accentColors.blue',
  purple: 'settings.accentColors.purple',
  magenta: 'settings.accentColors.magenta',
  red: 'settings.accentColors.red',
}

export const GeneralSection = ({ onSettingsChange }: GeneralSectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const { t } = useTranslation()

  const zoomPercent = Math.round(settings.pageZoom * 100)
  const clampZoom = (next: number): number =>
    Number(Math.min(PAGE_ZOOM_LIMITS.max, Math.max(PAGE_ZOOM_LIMITS.min, next)).toFixed(2))

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.general')}</h1>
          <p>{t('settings.themeDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.appearance')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.theme')}
              description={t('settings.themeDescription')}
            />
            <div className={styles.control}>
              <SegmentedControl<ThemeMode>
                value={settings.theme}
                options={[
                  {
                    value: 'system',
                    label: (
                      <span className={styles.segmentedOption}>
                        <Monitor size={13} />
                        {t('themes.system')}
                      </span>
                    ),
                  },
                  {
                    value: 'light',
                    label: (
                      <span className={styles.segmentedOption}>
                        <Sun size={13} />
                        {t('themes.light')}
                      </span>
                    ),
                  },
                  {
                    value: 'dark',
                    label: (
                      <span className={styles.segmentedOption}>
                        <Moon size={13} />
                        {t('themes.dark')}
                      </span>
                    ),
                  },
                ]}
                onChange={(theme) => void onSettingsChange({ theme })}
              />
            </div>
          </div>

          <div className={styles.rowWrap}>
            <SettingLabel
              title={t('settings.accentColor')}
              description={t('settings.accentColorDescription')}
            />
            <div className={styles.swatchControl}>
              <fieldset aria-label={t('settings.accentColor')} className={styles.colorSwatches}>
                {ACCENT_COLORS.map((color) => {
                  const selected = settings.accentColor === color
                  const hex = ACCENT_SWATCH_COLORS[color]
                  const label = t(ACCENT_LABEL_KEYS[color])
                  return (
                    <Tooltip key={color} title={label}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        aria-label={label}
                        className={`${styles.colorSwatch} ${selected ? styles.colorSwatchSelected : ''}`}
                        style={{ backgroundColor: hex, '--swatch-ring': hex } as CSSProperties}
                        onClick={() => void onSettingsChange({ accentColor: color })}
                      >
                        {selected && <Check size={12} strokeWidth={2.75} />}
                      </button>
                    </Tooltip>
                  )
                })}
              </fieldset>
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.pageZoom')}
              description={t('settings.pageZoomDescription')}
            />
            <div className={styles.control}>
              <div className={styles.stepper}>
                <Tooltip title={t('settings.zoomOut')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t('settings.zoomOut')}
                    disabled={settings.pageZoom <= PAGE_ZOOM_LIMITS.min}
                    icon={<Minus size={13} />}
                    onClick={() =>
                      void onSettingsChange({
                        pageZoom: clampZoom(settings.pageZoom - PAGE_ZOOM_LIMITS.step),
                      })
                    }
                  />
                </Tooltip>
                <span className={styles.stepperValue}>{zoomPercent}%</span>
                <Tooltip title={t('settings.zoomIn')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t('settings.zoomIn')}
                    disabled={settings.pageZoom >= PAGE_ZOOM_LIMITS.max}
                    icon={<Plus size={13} />}
                    onClick={() =>
                      void onSettingsChange({
                        pageZoom: clampZoom(settings.pageZoom + PAGE_ZOOM_LIMITS.step),
                      })
                    }
                  />
                </Tooltip>
              </div>
              <Tooltip title={t('settings.resetZoom')}>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('settings.resetZoom')}
                  disabled={settings.pageZoom === PAGE_ZOOM_LIMITS.default}
                  icon={<RotateCcw size={13} />}
                  onClick={() => void onSettingsChange({ pageZoom: PAGE_ZOOM_LIMITS.default })}
                />
              </Tooltip>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.general')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.interfaceLanguage')}
              description={t('settings.interfaceLanguageDescription')}
            />
            <div className={styles.control}>
              <SelectField<AppLocale>
                className={styles.compactControl}
                value={settings.uiLanguage}
                ariaLabel={t('settings.interfaceLanguage')}
                options={APP_LOCALES.map((code) => ({
                  value: code,
                  label: t(`locales.${code}`),
                }))}
                onChange={(uiLanguage) => void onSettingsChange({ uiLanguage })}
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.timeFormat')}
              description={t('settings.timeFormatDescription')}
            />
            <div className={styles.control}>
              <SegmentedControl<TimeFormat>
                value={settings.timeFormat}
                options={TIME_FORMATS.map((format) => ({
                  value: format,
                  label: t(`settings.timeFormats.${format}`),
                }))}
                onChange={(timeFormat) => void onSettingsChange({ timeFormat })}
              />
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
