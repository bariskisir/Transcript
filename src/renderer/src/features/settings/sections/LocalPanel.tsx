import { LOCAL_TRANSCRIPTION_LANGUAGES, type LocalModelInfo } from '@shared/localTranscription'
import type { AppSettingsPatch } from '@shared/types'
import { Download, FolderOpen, Play, RefreshCw, Square, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import {
  AlertBanner,
  EmptyState,
  ProgressBar,
  SettingLabel,
  Spinner,
  Tag,
} from '@renderer/ui/Feedback'
import { SearchField } from '@renderer/ui/Fields'
import { ConfirmModal } from '@renderer/ui/Modal'
import { SelectField } from '@renderer/ui/SelectField'
import { useToast } from '@renderer/ui/Toast'
import { formatBytes } from '@renderer/utils/formatters'
import { formatLanguageName } from '@renderer/utils/languageNames'
import styles from '../SettingsPage.module.css'

interface LocalPanelProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

const logger = createRendererLogger('LocalPanel')

export const LocalPanel = ({ onSettingsChange }: LocalPanelProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings.transcriptionProviderSettings.local)
  const models = useAppSelector((state) => state.localModels)
  const operations = useAppSelector((state) => state.localModelOperations)
  const engineState = useAppSelector((state) => state.localEngineState)
  const { showError } = useToast()
  const { t, locale } = useTranslation()

  const [search, setSearch] = useState('')
  const [languageFilter, setLanguageFilter] = useState('all')
  const [scanning, setScanning] = useState(false)
  const [busyModelId, setBusyModelId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<LocalModelInfo | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    void window.app
      .getLocalModels()
      .then((loaded) => appStore.setLocalModels(loaded))
      .catch((error: unknown) => logger.warn('Local models could not be loaded.', error))
  }, [])

  const downloadedModels = useMemo(() => models.filter((model) => model.isDownloaded), [models])
  const selectedModel = useMemo(
    () => models.find((model) => model.id === settings.modelId),
    [models, settings.modelId],
  )

  const filteredModels = useMemo(() => {
    const query = search.trim().toLowerCase()
    return models.filter((model) => {
      if (
        languageFilter !== 'all' &&
        !model.languages.includes(languageFilter) &&
        !model.supportsLanguageDetection
      ) {
        return false
      }
      if (!query) return true
      return (
        model.name.toLowerCase().includes(query) ||
        model.id.toLowerCase().includes(query) ||
        model.family.toLowerCase().includes(query)
      )
    })
  }, [languageFilter, models, search])

  const languageFilterOptions = useMemo(() => {
    const codes = new Set<string>()
    for (const model of models) {
      for (const language of model.languages) codes.add(language)
    }
    return [
      { value: 'all', label: t('settings.localAllLanguages') },
      ...[...codes].sort().map((code) => ({
        value: code,
        label: formatLanguageName(code, locale, t('settings.automaticLanguage')),
      })),
    ]
  }, [locale, models, t])

  const speechLanguageOptions = useMemo(() => {
    const supported = selectedModel?.languages ?? [...LOCAL_TRANSCRIPTION_LANGUAGES]
    const supportsAuto = selectedModel?.supportsLanguageDetection ?? true
    return [
      ...(supportsAuto
        ? [
            {
              value: 'auto',
              label: t('settings.automaticLanguage'),
              searchText: t('settings.automaticLanguage'),
            },
          ]
        : []),
      ...[...new Set(supported)].map((code) => {
        const label = formatLanguageName(code, locale, t('settings.automaticLanguage'))
        return { value: code, label, searchText: `${label} ${code}` }
      }),
    ]
  }, [locale, selectedModel, t])

  const updateLocal = (
    patch: NonNullable<AppSettingsPatch['transcriptionProviderSettings']>['local'],
  ): void => {
    void onSettingsChange({ transcriptionProviderSettings: { local: patch } })
  }

  const handleSelectModel = async (modelId: string): Promise<void> => {
    setBusyModelId(modelId)
    try {
      const updated = await window.app.selectLocalModel(modelId)
      appStore.setSettings(updated)
    } catch (error) {
      logger.error('Local model could not be loaded.', error)
      showError(t('settings.localModelLoadFailed'))
    } finally {
      setBusyModelId(null)
    }
  }

  const handleEjectModel = async (): Promise<void> => {
    setBusyModelId('__eject__')
    try {
      const updated = await window.app.ejectLocalModel()
      appStore.setSettings(updated)
    } catch (error) {
      logger.error('Local model could not be ejected.', error)
      showError(t('settings.localModelEjectFailed'))
    } finally {
      setBusyModelId(null)
    }
  }

  const handleRescan = async (): Promise<void> => {
    setScanning(true)
    try {
      appStore.setLocalModels(await window.app.rescanLocalModels())
    } catch (error) {
      logger.error('Local model scan failed.', error)
      showError(t('errors.generic'))
    } finally {
      setScanning(false)
    }
  }

  const handleDownload = async (modelId: string): Promise<void> => {
    try {
      await window.app.downloadLocalModel(modelId)
    } catch (error) {
      logger.error('Local model download failed.', error)
      const details = error instanceof Error ? error.message : String(error)
      showError(t('errors.runtimeDetails', { details }))
    }
  }

  const handleDelete = async (): Promise<void> => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const updated = await window.app.deleteLocalModel(deleteTarget.id)
      appStore.setSettings(updated)
      setDeleteTarget(null)
    } catch (error) {
      logger.error('Local model deletion failed.', error)
      showError(t('errors.generic'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.recognition')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.bannerRow}>
            <AlertBanner tone="info">{t('settings.localHardwareNotice')}</AlertBanner>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.model')}
              description={t('settings.localSelectedModelDescription')}
            />
            <div className={styles.control}>
              <SelectField
                className={styles.wideControl}
                value={settings.modelId}
                placeholder={t('settings.localSelectModel')}
                disabled={downloadedModels.length === 0 || engineState.state === 'loading'}
                ariaLabel={t('settings.model')}
                options={downloadedModels.map((model) => ({
                  value: model.id,
                  label: model.name,
                }))}
                onChange={(modelId) => void handleSelectModel(modelId)}
              />
              {settings.modelId && (
                <Button
                  size="sm"
                  loading={busyModelId === '__eject__'}
                  icon={<Square size={12} />}
                  onClick={() => void handleEjectModel()}
                >
                  {t('settings.localEjectModel')}
                </Button>
              )}
            </div>
          </div>

          {engineState.state === 'loading' && (
            <div className={styles.bannerRow}>
              <AlertBanner tone="info">
                <span className={styles.segmentedOption}>
                  <Spinner size={13} />
                  {t('settings.localLoadingModel')}
                </span>
              </AlertBanner>
            </div>
          )}

          {engineState.state === 'error' && engineState.message && (
            <div className={styles.bannerRow}>
              <AlertBanner tone="error">{engineState.message}</AlertBanner>
            </div>
          )}

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.speechLanguage')}
              description={t('settings.localLanguageDescription')}
            />
            <div className={styles.control}>
              <SelectField
                searchable
                className={styles.compactControl}
                value={settings.language}
                ariaLabel={t('settings.speechLanguage')}
                options={speechLanguageOptions}
                onChange={(language) => updateLocal({ language })}
              />
            </div>
          </div>
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.localModels')}</h2>
          <div className={styles.control}>
            <Button
              size="sm"
              loading={scanning}
              icon={<RefreshCw size={13} />}
              onClick={() => void handleRescan()}
            >
              {t('settings.localScan')}
            </Button>
            <Button
              size="sm"
              icon={<FolderOpen size={13} />}
              onClick={() => void window.app.openLocalModelsDirectory()}
            >
              {t('settings.localOpenFolder')}
            </Button>
          </div>
        </div>

        <div className={styles.toolbar}>
          <SearchField
            className={styles.toolbarSearch}
            value={search}
            placeholder={t('settings.localSearchModels')}
            ariaLabel={t('settings.localSearchModels')}
            onChange={setSearch}
          />
          <SelectField
            className={styles.compactControl}
            searchable
            value={languageFilter}
            ariaLabel={t('settings.localAllLanguages')}
            options={languageFilterOptions}
            onChange={setLanguageFilter}
          />
        </div>

        <div className={styles.localModelList}>
          {filteredModels.length === 0 ? (
            <EmptyState title={t('settings.localNoModels')} />
          ) : (
            filteredModels.map((model) => {
              const operation = operations[model.id]
              const isDownloading =
                model.isDownloading ||
                operation?.phase === 'downloading' ||
                operation?.phase === 'verifying'
              const isSelected = settings.modelId === model.id
              const percent = Math.round(operation?.percentage ?? 0)
              return (
                <div
                  key={model.id}
                  className={`${styles.localModelCard} ${isSelected ? styles.localModelActive : ''}`}
                >
                  <div className={styles.localModelHeader}>
                    <div className={styles.localModelInfo}>
                      <div className={styles.localModelTitleRow}>
                        <strong>{model.name}</strong>
                        {model.isRecommended && (
                          <Tag tone="primary">{t('settings.recommended')}</Tag>
                        )}
                        {model.isDownloaded && (
                          <Tag tone="success">{t('settings.localDownloaded')}</Tag>
                        )}
                        {model.origin === 'huggingface' && (
                          <Tag>{t('settings.localSharedCache')}</Tag>
                        )}
                      </div>
                      <span className={styles.localModelDesc}>{model.description}</span>
                      <div className={styles.localModelMeta}>
                        {model.sizeBytes > 0 && <span>{formatBytes(model.sizeBytes)}</span>}
                        <span>{model.family}</span>
                        <span>{model.license}</span>
                        {model.partialBytes > 0 && !model.isDownloaded && (
                          <span>{formatBytes(model.partialBytes)}</span>
                        )}
                      </div>
                    </div>

                    <div className={styles.localModelActions}>
                      {isDownloading ? (
                        <Button
                          size="sm"
                          icon={<X size={13} />}
                          onClick={() => void window.app.cancelLocalModelDownload(model.id)}
                        >
                          {t('common.cancel')}
                        </Button>
                      ) : model.isDownloaded ? (
                        <>
                          {!isSelected && (
                            <Button
                              size="sm"
                              variant="primary"
                              loading={busyModelId === model.id}
                              icon={<Play size={12} />}
                              onClick={() => void handleSelectModel(model.id)}
                            >
                              {t('settings.localUseModel')}
                            </Button>
                          )}
                          {model.canDelete && (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={t('common.delete')}
                              icon={<Trash2 size={13} />}
                              onClick={() => setDeleteTarget(model)}
                            />
                          )}
                        </>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            icon={<Download size={13} />}
                            onClick={() => void handleDownload(model.id)}
                          >
                            {model.partialBytes > 0
                              ? t('settings.localResumeDownload')
                              : t('settings.localDownload')}
                          </Button>
                          {model.canDelete && (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={t('common.delete')}
                              icon={<Trash2 size={13} />}
                              onClick={() => setDeleteTarget(model)}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {isDownloading && (
                    <>
                      <ProgressBar percent={percent} />
                      <div className={styles.downloadMeta}>
                        <span>
                          {operation?.phase === 'verifying'
                            ? t('settings.localVerifying')
                            : `${percent}%`}
                        </span>
                        <span>
                          {operation?.downloadedBytes
                            ? `${formatBytes(operation.downloadedBytes)}${
                                operation.totalBytes
                                  ? ` / ${formatBytes(operation.totalBytes)}`
                                  : ''
                              }`
                            : ''}
                          {operation?.bytesPerSecond
                            ? ` · ${formatBytes(operation.bytesPerSecond)}/s`
                            : ''}
                        </span>
                      </div>
                    </>
                  )}

                  {operation?.phase === 'error' && operation.message && (
                    <AlertBanner tone="error">{operation.message}</AlertBanner>
                  )}
                </div>
              )
            })
          )}
        </div>
      </section>

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('settings.localDeleteModelTitle')}
        description={t('settings.localDeleteModelDescription')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        danger
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  )
}
