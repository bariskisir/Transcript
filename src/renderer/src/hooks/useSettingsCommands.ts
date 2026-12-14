import type { RemoteTranscriptionProvider } from '@shared/transcription'
import type { AppSettingsPatch } from '@shared/types'
import { useCallback, useMemo } from 'react'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { SettingsPersistenceQueue } from '@renderer/state/SettingsPersistenceQueue'
import { useToast } from '@renderer/ui/Toast'
import { useTranslation } from './useTranslation'

const logger = createRendererLogger('SettingsCommands')
const persistenceQueue = new SettingsPersistenceQueue()

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const useSettingsCommands = () => {
  const { showError, showSuccess } = useToast()
  const { t } = useTranslation()

  const saveSettings = useCallback(
    async (patch: AppSettingsPatch): Promise<void> => {
      try {
        const saved = await persistenceQueue.enqueue(patch, window.app.saveSettings)
        appStore.setSettings(saved)
        document.documentElement.lang = saved.uiLanguage
        const currentSessionId = appStore.getState().currentSession?.id
        if (
          currentSessionId &&
          (patch.translationEnabled !== undefined ||
            patch.translationTargetLanguage !== undefined ||
            patch.translationProvider !== undefined)
        ) {
          await window.app
            .translateSession(
              currentSessionId,
              saved.translationEnabled,
              saved.translationProvider,
              saved.translationTargetLanguage,
            )
            .catch((error: unknown) => {
              logger.error('Transcript translation could not be scheduled.', error)
              showError(t('errors.generic'))
            })
        }
      } catch (error) {
        logger.error('Settings could not be saved.', error)
        showError(t('errors.generic'))
      }
    },
    [showError, t],
  )

  const saveApiKey = useCallback(
    async (provider: RemoteTranscriptionProvider, apiKey: string): Promise<boolean> => {
      try {
        const balance = await window.app.saveApiKey(provider, apiKey)
        appStore.setHasApiKey(provider, true)
        appStore.setApiBalance(provider, balance)
        showSuccess(t('notices.apiKeySaved'))
        return true
      } catch (error) {
        logger.error('Transcription API key validation failed.', error)
        showError(t('errors.runtimeDetails', { details: errorText(error) }))
        return false
      }
    },
    [showError, showSuccess, t],
  )

  const deleteApiKey = useCallback(
    async (provider: RemoteTranscriptionProvider): Promise<boolean> => {
      try {
        await window.app.deleteApiKey(provider)
        appStore.setHasApiKey(provider, false)
        appStore.setApiBalance(provider, [])
        showSuccess(t('notices.apiKeyRemoved'))
        return true
      } catch (error) {
        logger.error('Transcription API key could not be removed.', error)
        showError(t('errors.generic'))
        return false
      }
    },
    [showError, showSuccess, t],
  )

  const refreshApiBalance = useCallback(
    async (provider: RemoteTranscriptionProvider): Promise<void> => {
      try {
        appStore.setApiBalance(provider, await window.app.getApiBalance(provider))
      } catch (error) {
        logger.warn('Transcription provider balance could not be refreshed.', error)
        appStore.setApiBalance(provider, [])
      }
    },
    [],
  )

  return useMemo(
    () => ({
      deleteApiKey,
      refreshApiBalance,
      saveApiKey,
      saveSettings,
    }),
    [deleteApiKey, refreshApiBalance, saveApiKey, saveSettings],
  )
}
