import {
  DEEPGRAM_DIARIZATION_MODES,
  DEEPGRAM_REDACTION_MODES,
  type DeepgramSpeechModel,
} from '@shared/deepgram'
import { getTranscriptionProviderEnvVar } from '@shared/transcription'
import type { AppSettingsPatch } from '@shared/types'
import { ExternalLink, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useDesktopCommands } from '@renderer/hooks/useDesktopCommands'
import { useSettingsCommands } from '@renderer/hooks/useSettingsCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { AlertBanner, SettingLabel, Tag } from '@renderer/ui/Feedback'
import { NumberField, SecretField, TextField } from '@renderer/ui/Fields'
import { SelectField, type SelectOption } from '@renderer/ui/SelectField'
import { Switch } from '@renderer/ui/Switch'
import { TagInput } from '@renderer/ui/TagInput'
import { formatBalance, formatHourlyPrice } from '@renderer/utils/formatters'
import { formatLanguageName } from '@renderer/utils/languageNames'
import { getSearchMatchScore } from '@renderer/utils/modelSearch'
import styles from '../SettingsPage.module.css'

interface DeepgramPanelProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

interface DeepgramModelOption extends SelectOption<string> {
  model: DeepgramSpeechModel
}

const DEEPGRAM_CONSOLE_URL = 'https://console.deepgram.com'

export const DeepgramPanel = ({ onSettingsChange }: DeepgramPanelProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings.transcriptionProviderSettings.deepgram)
  const hasApiKey = useAppSelector((state) => state.hasApiKeys.deepgram)
  const environmentApiKeys = useAppSelector((state) => state.environmentApiKeys)
  const balance = useAppSelector((state) => state.apiBalances.deepgram)
  const models = useAppSelector((state) => state.deepgramModels)
  const commands = useSettingsCommands()
  const desktop = useDesktopCommands()
  const { t, locale } = useTranslation()

  const envVarName = getTranscriptionProviderEnvVar('deepgram')
  const envApiKey = environmentApiKeys[envVarName] ?? ''
  const isEnvManagedKey = Boolean(envApiKey)

  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [savedApiKey, setSavedApiKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)
  const [refreshingBalance, setRefreshingBalance] = useState(false)
  const [versionDraft, setVersionDraft] = useState(settings.modelVersion)

  useEffect(() => {
    setVersionDraft(settings.modelVersion)
  }, [settings.modelVersion])

  useEffect(() => {
    if (isEnvManagedKey) {
      setApiKeyDraft(envApiKey)
      setSavedApiKey(envApiKey)
      return
    }
    if (!hasApiKey) {
      setApiKeyDraft('')
      setSavedApiKey('')
      return
    }
    let active = true
    void window.app
      .getApiKey('deepgram')
      .then((stored) => {
        if (!active) return
        const value = stored ?? ''
        setApiKeyDraft(value)
        setSavedApiKey(value)
      })
      .catch(() => {
        if (!active) return
        setApiKeyDraft('')
        setSavedApiKey('')
      })
    return () => {
      active = false
    }
  }, [envApiKey, hasApiKey, isEnvManagedKey])

  useEffect(() => {
    if (models.length === 0) {
      void window.app
        .getDeepgramModels()
        .then((loaded) => appStore.setDeepgramModels(loaded))
        .catch(() => undefined)
    }
  }, [models.length])

  useEffect(() => {
    if (hasApiKey && balance.length === 0) {
      void commands.refreshApiBalance('deepgram')
    }
  }, [balance.length, commands, hasApiKey])

  const updateDeepgram = (
    patch: NonNullable<AppSettingsPatch['transcriptionProviderSettings']>['deepgram'],
  ): void => {
    void onSettingsChange({ transcriptionProviderSettings: { deepgram: patch } })
  }

  const selectedModel = useMemo(
    () => models.find((model) => model.id === settings.model),
    [models, settings.model],
  )

  const modelOptions = useMemo<DeepgramModelOption[]>(
    () =>
      models.map((model) => ({
        value: model.id,
        label: model.name,
        searchText: `${model.name} ${model.id}`,
        model,
      })),
    [models],
  )

  const languageOptions = useMemo(() => {
    const supported = selectedModel?.languages ?? [settings.language]
    return [...new Set(supported)].map((code) => {
      const label = formatLanguageName(code, locale, t('settings.automaticLanguage'))
      return { value: code, label, searchText: `${label} ${code}` }
    })
  }, [locale, selectedModel?.languages, settings.language, t])

  const redactionAllowed = settings.language.startsWith('en')
  const vocabularyParameter = selectedModel?.vocabularyParameter ?? 'keyterm'

  const handleSaveKey = async (): Promise<void> => {
    if (isEnvManagedKey || !apiKeyDraft.trim()) return
    setSavingKey(true)
    try {
      const trimmed = apiKeyDraft.trim()
      if (await commands.saveApiKey('deepgram', trimmed)) {
        setApiKeyDraft(trimmed)
        setSavedApiKey(trimmed)
      }
    } finally {
      setSavingKey(false)
    }
  }

  const handleDeleteKey = async (): Promise<void> => {
    if (isEnvManagedKey) return
    if (await commands.deleteApiKey('deepgram')) {
      setApiKeyDraft('')
      setSavedApiKey('')
    }
  }

  const handleRefreshBalance = async (): Promise<void> => {
    setRefreshingBalance(true)
    try {
      await commands.refreshApiBalance('deepgram')
    } finally {
      setRefreshingBalance(false)
    }
  }

  const handleModelChange = (modelId: string): void => {
    const target = models.find((model) => model.id === modelId)
    if (!target) {
      updateDeepgram({ model: modelId })
      return
    }
    const language = target.languages.includes(settings.language)
      ? settings.language
      : target.languages.includes('en')
        ? 'en'
        : (target.languages[0] ?? settings.language)
    updateDeepgram({
      model: modelId,
      language,
      ...(language.startsWith('en') ? {} : { redaction: 'none' as const }),
    })
  }

  const commitVersion = (): void => {
    const trimmed = versionDraft.trim() || 'latest'
    if (trimmed !== settings.modelVersion) updateDeepgram({ modelVersion: trimmed })
  }

  return (
    <>
      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.connection')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.rowStacked}>
            <div className={styles.rowTop}>
              <SettingLabel
                title={t('settings.apiKey')}
                description={
                  isEnvManagedKey
                    ? t('settings.apiKeyManagedByEnv', { name: envVarName })
                    : t('settings.apiKeyDescription')
                }
              />
              <div className={styles.control}>
                {isEnvManagedKey && <Tag tone="default">{envVarName}</Tag>}
                <Tag tone={hasApiKey ? 'success' : 'warning'}>
                  {hasApiKey ? t('settings.apiKeyConnected') : t('settings.apiKeyMissing')}
                </Tag>
                <Button
                  size="sm"
                  icon={<ExternalLink size={13} />}
                  onClick={() => void desktop.openExternal(DEEPGRAM_CONSOLE_URL)}
                >
                  {t('settings.getApiKey')}
                </Button>
              </div>
            </div>
            {!hasApiKey && (
              <AlertBanner tone="info">{t('settings.apiKeyCreditNotice')}</AlertBanner>
            )}
            <div className={styles.inlineForm}>
              <SecretField
                className={styles.inlineFormField}
                value={isEnvManagedKey ? envApiKey : apiKeyDraft}
                readOnly={isEnvManagedKey}
                placeholder={t('settings.apiKeyPlaceholder')}
                ariaLabel={t('settings.apiKey')}
                onChange={isEnvManagedKey ? undefined : setApiKeyDraft}
                onKeyDown={(event) => {
                  if (!isEnvManagedKey && event.key === 'Enter') void handleSaveKey()
                }}
              />
              {!isEnvManagedKey && (
                <Button
                  variant="primary"
                  loading={savingKey}
                  disabled={!apiKeyDraft.trim() || apiKeyDraft.trim() === savedApiKey}
                  onClick={() => void handleSaveKey()}
                >
                  {t('common.save')}
                </Button>
              )}
              {hasApiKey && !isEnvManagedKey && (
                <Button
                  variant="ghost"
                  aria-label={t('common.delete')}
                  icon={<Trash2 size={14} />}
                  onClick={() => void handleDeleteKey()}
                />
              )}
            </div>
          </div>

          {hasApiKey && (
            <div className={styles.row}>
              <SettingLabel
                title={t('settings.apiBalance')}
                description={t('settings.apiBalanceDescription')}
              />
              <div className={styles.control}>
                {balance.length > 0 && <Tag tone="primary">{formatBalance(balance)}</Tag>}
                <Button
                  size="sm"
                  loading={refreshingBalance}
                  icon={<RefreshCw size={13} />}
                  onClick={() => void handleRefreshBalance()}
                >
                  {t('common.refresh')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.recognition')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.model')}
              description={t('settings.modelDescription')}
            />
            <div className={styles.control}>
              <SelectField<string, DeepgramModelOption>
                className={styles.wideControl}
                searchable
                searchPlaceholder={t('settings.searchModels')}
                popupMinWidth={320}
                value={settings.model}
                ariaLabel={t('settings.model')}
                options={modelOptions}
                filterOption={(query, option) =>
                  getSearchMatchScore(query, [
                    { value: option.model.name, weight: 0, allowAbbreviation: true },
                    { value: option.model.id, weight: 1, allowAbbreviation: true },
                  ]) !== null
                }
                renderOption={(option) => (
                  <span className={styles.modelOption}>
                    <span className={styles.modelOptionName}>{option.model.name}</span>
                    {option.model.hourlyPriceUsd !== null && (
                      <span className={styles.modelOptionMeta}>
                        {formatHourlyPrice(option.model.hourlyPriceUsd)}
                      </span>
                    )}
                  </span>
                )}
                onChange={handleModelChange}
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.speechLanguage')}
              description={t('settings.speechLanguageDescription')}
            />
            <div className={styles.control}>
              <SelectField
                searchable
                className={styles.compactControl}
                value={settings.language}
                ariaLabel={t('settings.speechLanguage')}
                options={languageOptions}
                onChange={(language) =>
                  updateDeepgram({
                    language,
                    ...(language.startsWith('en') ? {} : { redaction: 'none' as const }),
                  })
                }
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.modelVersion')}
              description={t('settings.modelVersionDescription')}
            />
            <div className={styles.control}>
              <TextField
                className={styles.compactControl}
                value={versionDraft}
                maxLength={64}
                ariaLabel={t('settings.modelVersion')}
                onChange={setVersionDraft}
                onBlur={commitVersion}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitVersion()
                }}
              />
            </div>
          </div>

          <div className={styles.rowStacked}>
            <SettingLabel
              title={t('settings.vocabulary')}
              description={t('settings.vocabularyDescription', {
                parameter: vocabularyParameter,
              })}
            />
            <TagInput
              values={settings.vocabulary}
              placeholder={t('settings.vocabularyPlaceholder')}
              ariaLabel={t('settings.vocabulary')}
              onChange={(vocabulary) => updateDeepgram({ vocabulary })}
            />
          </div>
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.formatting')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.punctuation')}
              description={t('settings.punctuationDescription')}
            />
            <Switch
              checked={settings.punctuate}
              ariaLabel={t('settings.punctuation')}
              onChange={(punctuate) => updateDeepgram({ punctuate })}
            />
          </div>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.smartFormat')}
              description={t('settings.smartFormatDescription')}
            />
            <Switch
              checked={settings.smartFormat}
              ariaLabel={t('settings.smartFormat')}
              onChange={(smartFormat) => updateDeepgram({ smartFormat })}
            />
          </div>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.numerals')}
              description={t('settings.numeralsDescription')}
            />
            <Switch
              checked={settings.numerals}
              ariaLabel={t('settings.numerals')}
              onChange={(numerals) => updateDeepgram({ numerals })}
            />
          </div>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.profanityFilter')}
              description={t('settings.profanityFilterDescription')}
            />
            <Switch
              checked={settings.profanityFilter}
              ariaLabel={t('settings.profanityFilter')}
              onChange={(profanityFilter) => updateDeepgram({ profanityFilter })}
            />
          </div>
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.segmentation')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.endpointing')}
              description={t('settings.endpointingDescription')}
            />
            <div className={styles.unitField}>
              <NumberField
                className={styles.numberCompact}
                value={settings.endpointingMs}
                min={10}
                max={5_000}
                ariaLabel={t('settings.endpointing')}
                onChange={(endpointingMs) => updateDeepgram({ endpointingMs })}
              />
              <span className={styles.unitLabel}>ms</span>
            </div>
          </div>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.utteranceEnd')}
              description={t('settings.utteranceEndDescription')}
            />
            <div className={styles.unitField}>
              <NumberField
                className={styles.numberCompact}
                value={settings.utteranceEndMs}
                min={1_000}
                max={5_000}
                ariaLabel={t('settings.utteranceEnd')}
                onChange={(utteranceEndMs) => updateDeepgram({ utteranceEndMs })}
              />
              <span className={styles.unitLabel}>ms</span>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.analysisPrivacy')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.diarization')}
              description={t('settings.diarizationDescription')}
            />
            <div className={styles.control}>
              <SelectField
                className={styles.compactControl}
                value={settings.diarization}
                ariaLabel={t('settings.diarization')}
                options={DEEPGRAM_DIARIZATION_MODES.map((mode) => ({
                  value: mode,
                  label: t(`settings.diarizationModes.${mode}`),
                }))}
                onChange={(diarization) => updateDeepgram({ diarization })}
              />
            </div>
          </div>
          <div className={`${styles.row} ${!redactionAllowed ? styles.rowDisabled : ''}`}>
            <SettingLabel
              title={t('settings.redaction')}
              description={t('settings.redactionDescription')}
            />
            <div className={styles.control}>
              <SelectField
                className={styles.compactControl}
                value={redactionAllowed ? settings.redaction : 'none'}
                disabled={!redactionAllowed}
                ariaLabel={t('settings.redaction')}
                options={DEEPGRAM_REDACTION_MODES.map((mode) => ({
                  value: mode,
                  label: t(`settings.redactionModes.${mode}`),
                }))}
                onChange={(redaction) => updateDeepgram({ redaction })}
              />
            </div>
          </div>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.mipOptOut')}
              description={t('settings.mipOptOutDescription')}
            />
            <Switch
              checked={settings.mipOptOut}
              ariaLabel={t('settings.mipOptOut')}
              onChange={(mipOptOut) => updateDeepgram({ mipOptOut })}
            />
          </div>
        </div>
      </section>
    </>
  )
}
