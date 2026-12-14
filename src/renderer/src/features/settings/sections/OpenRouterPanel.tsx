import {
  OPENROUTER_KEYS_URL,
  type OpenRouterSpeechModel,
  ORDERED_OPENROUTER_TRANSCRIPTION_LANGUAGES,
} from '@shared/openrouter'
import {
  getTranscriptionProviderEnvVar,
  REST_TRANSCRIPTION_SPEEDS,
  type RestTranscriptionSpeed,
} from '@shared/transcription'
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
import { SecretField } from '@renderer/ui/Fields'
import { SegmentedControl } from '@renderer/ui/SegmentedControl'
import { SelectField, type SelectOption } from '@renderer/ui/SelectField'
import { formatBalance, formatHourlyPrice } from '@renderer/utils/formatters'
import { formatLanguageName } from '@renderer/utils/languageNames'
import { getSearchMatchScore } from '@renderer/utils/modelSearch'
import styles from '../SettingsPage.module.css'

interface OpenRouterPanelProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

interface OpenRouterModelOption extends SelectOption<string> {
  model: OpenRouterSpeechModel
}

export const OpenRouterPanel = ({ onSettingsChange }: OpenRouterPanelProps): React.JSX.Element => {
  const settings = useAppSelector(
    (state) => state.settings.transcriptionProviderSettings.openrouter,
  )
  const hasApiKey = useAppSelector((state) => state.hasApiKeys.openrouter)
  const environmentApiKeys = useAppSelector((state) => state.environmentApiKeys)
  const balance = useAppSelector((state) => state.apiBalances.openrouter)
  const models = useAppSelector((state) => state.openRouterModels)
  const commands = useSettingsCommands()
  const desktop = useDesktopCommands()
  const { t, locale } = useTranslation()

  const envVarName = getTranscriptionProviderEnvVar('openrouter')
  const envApiKey = environmentApiKeys[envVarName] ?? ''
  const isEnvManagedKey = Boolean(envApiKey)

  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [savedApiKey, setSavedApiKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)
  const [refreshingBalance, setRefreshingBalance] = useState(false)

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
      .getApiKey('openrouter')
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
        .getOpenRouterModels()
        .then((loaded) => appStore.setOpenRouterModels(loaded))
        .catch(() => undefined)
    }
  }, [models.length])

  useEffect(() => {
    if (hasApiKey && balance.length === 0) {
      void commands.refreshApiBalance('openrouter')
    }
  }, [balance.length, commands, hasApiKey])

  const updateOpenRouter = (
    patch: NonNullable<AppSettingsPatch['transcriptionProviderSettings']>['openrouter'],
  ): void => {
    void onSettingsChange({ transcriptionProviderSettings: { openrouter: patch } })
  }

  const modelOptions = useMemo<OpenRouterModelOption[]>(
    () =>
      models.map((model) => ({
        value: model.id,
        label: model.name,
        searchText: `${model.name} ${model.id}`,
        model,
      })),
    [models],
  )

  const languageOptions = useMemo(
    () => [
      {
        value: '',
        label: t('settings.automaticLanguage'),
        searchText: t('settings.automaticLanguage'),
      },
      ...ORDERED_OPENROUTER_TRANSCRIPTION_LANGUAGES.map((code) => {
        const label = formatLanguageName(code, locale, t('settings.automaticLanguage'))
        return { value: code, label, searchText: `${label} ${code}` }
      }),
    ],
    [locale, t],
  )

  const handleSaveKey = async (): Promise<void> => {
    if (isEnvManagedKey || !apiKeyDraft.trim()) return
    setSavingKey(true)
    try {
      const trimmed = apiKeyDraft.trim()
      if (await commands.saveApiKey('openrouter', trimmed)) {
        setApiKeyDraft(trimmed)
        setSavedApiKey(trimmed)
      }
    } finally {
      setSavingKey(false)
    }
  }

  const handleDeleteKey = async (): Promise<void> => {
    if (isEnvManagedKey) return
    if (await commands.deleteApiKey('openrouter')) {
      setApiKeyDraft('')
      setSavedApiKey('')
    }
  }

  const handleRefreshBalance = async (): Promise<void> => {
    setRefreshingBalance(true)
    try {
      await commands.refreshApiBalance('openrouter')
    } finally {
      setRefreshingBalance(false)
    }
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
                title={t('settings.openRouterApiKey')}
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
                  onClick={() => void desktop.openExternal(OPENROUTER_KEYS_URL)}
                >
                  {t('settings.getApiKey')}
                </Button>
              </div>
            </div>
            {!hasApiKey && (
              <AlertBanner tone="info">{t('settings.openRouterApiKeyCreditNotice')}</AlertBanner>
            )}
            <div className={styles.inlineForm}>
              <SecretField
                className={styles.inlineFormField}
                value={isEnvManagedKey ? envApiKey : apiKeyDraft}
                readOnly={isEnvManagedKey}
                placeholder={t('settings.apiKeyPlaceholder')}
                ariaLabel={t('settings.openRouterApiKey')}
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
                title={t('settings.openRouterApiBalance')}
                description={t('settings.openRouterApiBalanceDescription')}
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
              description={t('settings.openRouterModelDescription')}
            />
            <div className={styles.control}>
              <SelectField<string, OpenRouterModelOption>
                className={styles.wideControl}
                searchable
                searchPlaceholder={t('settings.searchModels')}
                popupMinWidth={340}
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
                    <span className={styles.modelOptionMeta}>
                      {formatHourlyPrice(option.model.hourlyPriceUsd)}
                    </span>
                  </span>
                )}
                onChange={(model) => updateOpenRouter({ model })}
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.speechLanguage')}
              description={t('settings.openRouterLanguageDescription')}
            />
            <div className={styles.control}>
              <SelectField
                searchable
                className={styles.compactControl}
                value={settings.language}
                ariaLabel={t('settings.speechLanguage')}
                options={languageOptions}
                onChange={(language) => updateOpenRouter({ language })}
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.transcriptSpeed')}
              description={t('settings.transcriptSpeedDescription')}
            />
            <div className={styles.control}>
              <SegmentedControl<RestTranscriptionSpeed>
                value={settings.speed}
                options={REST_TRANSCRIPTION_SPEEDS.map((speed) => ({
                  value: speed,
                  label: t(`settings.transcriptionSpeeds.${speed}`),
                }))}
                onChange={(speed) => updateOpenRouter({ speed })}
              />
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
