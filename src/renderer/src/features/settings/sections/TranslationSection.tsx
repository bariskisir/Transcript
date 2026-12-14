import {
  TRANSLATION_PROVIDERS,
  TRANSLATION_TARGET_LANGUAGES,
  type TranslationProvider,
  type TranslationTargetLanguage,
} from '@shared/translation'
import type { AppSettingsPatch } from '@shared/types'
import { useMemo } from 'react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { SettingLabel } from '@renderer/ui/Feedback'
import { SelectField } from '@renderer/ui/SelectField'
import { Switch } from '@renderer/ui/Switch'
import styles from '../SettingsPage.module.css'

interface TranslationSectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const TranslationSection = ({
  onSettingsChange,
}: TranslationSectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const { t, locale } = useTranslation()

  const translationLanguageOptions = useMemo(() => {
    const names = new Intl.DisplayNames([locale, 'en'], { type: 'language' })
    return TRANSLATION_TARGET_LANGUAGES.map((code) => {
      let label = code.toUpperCase()
      try {
        label = names.of(code) ?? label
      } catch {
        label = code.toUpperCase()
      }
      return { value: code, label, searchText: `${label} ${code}` }
    })
  }, [locale])

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.translation')}</h1>
          <p>{t('settings.translationProviderDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.translationService')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.translationProvider')}
              description={t('settings.translationProviderDescription')}
            />
            <div className={styles.control}>
              <SelectField<TranslationProvider>
                className={styles.compactControl}
                value={settings.translationProvider}
                ariaLabel={t('settings.translationProvider')}
                options={TRANSLATION_PROVIDERS.map((provider) => ({
                  value: provider,
                  label: t(`settings.translationProviders.${provider}`),
                }))}
                onChange={(translationProvider) => void onSettingsChange({ translationProvider })}
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.translateTo')}
              description={t('settings.translateToDescription')}
            />
            <div className={styles.control}>
              <SelectField<TranslationTargetLanguage>
                className={styles.compactControl}
                searchable
                searchPlaceholder={t('settings.searchModels')}
                value={settings.translationTargetLanguage}
                disabled={!settings.translationEnabled}
                ariaLabel={t('settings.translateTo')}
                options={translationLanguageOptions}
                onChange={(translationTargetLanguage) =>
                  void onSettingsChange({ translationTargetLanguage })
                }
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.translation')}
              description={t('settings.translateToDescription')}
            />
            <Switch
              checked={settings.translationEnabled}
              ariaLabel={t('settings.translation')}
              onChange={(translationEnabled) => void onSettingsChange({ translationEnabled })}
            />
          </div>
        </div>
      </section>
    </>
  )
}
