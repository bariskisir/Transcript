import { TRANSCRIPTION_PROVIDERS, type TranscriptionProvider } from '@shared/transcription'
import type { AppSettingsPatch } from '@shared/types'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { SettingLabel } from '@renderer/ui/Feedback'
import { SegmentedControl } from '@renderer/ui/SegmentedControl'
import styles from '../SettingsPage.module.css'
import { DeepgramPanel } from './DeepgramPanel'
import { LocalPanel } from './LocalPanel'
import { OpenRouterPanel } from './OpenRouterPanel'

interface TranscriptionSectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const TranscriptionSection = ({
  onSettingsChange,
}: TranscriptionSectionProps): React.JSX.Element => {
  const provider = useAppSelector((state) => state.settings.transcriptionProvider)
  const { t } = useTranslation()

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.transcription')}</h1>
          <p>{t('settings.transcriptionProviderDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.transcriptionProvider')}
              description={t('settings.transcriptionProviderDescription')}
            />
            <div className={styles.control}>
              <SegmentedControl<TranscriptionProvider>
                value={provider}
                options={TRANSCRIPTION_PROVIDERS.map((candidate) => ({
                  value: candidate,
                  label: t(`settings.transcriptionProviders.${candidate}`),
                }))}
                onChange={(transcriptionProvider) =>
                  void onSettingsChange({ transcriptionProvider })
                }
              />
            </div>
          </div>
        </div>
      </section>

      {provider === 'deepgram' && <DeepgramPanel onSettingsChange={onSettingsChange} />}
      {provider === 'openrouter' && <OpenRouterPanel onSettingsChange={onSettingsChange} />}
      {provider === 'local' && <LocalPanel onSettingsChange={onSettingsChange} />}
    </>
  )
}
