import { getActiveTranscriptionLanguage } from '@shared/transcription'
import type { SessionFormat } from '@shared/types'
import { useCallback } from 'react'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { useToast } from '@renderer/ui/Toast'
import { toSessionSummary } from '@renderer/utils/formatters'
import { useTranslation } from './useTranslation'

const logger = createRendererLogger('SessionCommands')
let selectionRevision = 0

export const useSessionCommands = () => {
  const sessions = useAppSelector((state) => state.sessions)
  const currentSessionId = useAppSelector((state) => state.currentSession?.id ?? null)
  const speechLanguage = useAppSelector((state) => {
    const providerSettings =
      state.settings.transcriptionProviderSettings[state.settings.transcriptionProvider]
    return getActiveTranscriptionLanguage(providerSettings) || state.settings.uiLanguage
  })
  const translationProvider = useAppSelector((state) => state.settings.translationProvider)
  const translationEnabled = useAppSelector((state) => state.settings.translationEnabled)
  const translationTargetLanguage = useAppSelector(
    (state) => state.settings.translationTargetLanguage,
  )
  const { showError, showSuccess } = useToast()
  const { t } = useTranslation()

  const openSession = useCallback(
    async (id: string): Promise<void> => {
      const revision = ++selectionRevision
      try {
        const sessionDoc = await window.app.getSession(id)
        if (revision === selectionRevision) appStore.setCurrentSession(sessionDoc)
      } catch (error) {
        if (revision !== selectionRevision) return
        logger.error('Session could not be loaded.', error)
        showError(t('errors.generic'))
      }
    },
    [showError, t],
  )

  const createSession = useCallback(async (): Promise<void> => {
    const revision = ++selectionRevision
    try {
      const sessionDoc = await window.app.createSession(speechLanguage)
      appStore.addSessionSummary(toSessionSummary(sessionDoc))
      if (revision === selectionRevision) appStore.setCurrentSession(sessionDoc)
    } catch (error) {
      logger.error('Session workspace could not be created.', error)
      showError(t('errors.generic'))
    }
  }, [showError, speechLanguage, t])

  const renameSession = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      try {
        const sessionDoc = await window.app.renameSession(id, title)
        appStore.replaceCurrentSession(sessionDoc)
        appStore.replaceSessionSummary(toSessionSummary(sessionDoc))
        return true
      } catch (error) {
        logger.error('Session could not be renamed.', error)
        showError(t('errors.generic'))
        return false
      }
    },
    [showError, t],
  )

  const deleteSession = useCallback(
    async (id: string): Promise<void> => {
      const revision = ++selectionRevision
      try {
        const result = await window.app.deleteSession(id)
        if (!result.deleted) return
        appStore.removeSessionSummary(id)
        const remaining = sessions.filter((item) => item.id !== id)
        if (result.replacement) {
          appStore.addSessionSummary(toSessionSummary(result.replacement))
        }
        if (currentSessionId !== id) return
        const nextSession =
          result.replacement ?? (remaining[0] ? await window.app.getSession(remaining[0].id) : null)
        if (revision === selectionRevision) appStore.setCurrentSession(nextSession)
      } catch (error) {
        logger.error('Session could not be deleted.', error)
        showError(t('errors.generic'))
      }
    },
    [currentSessionId, sessions, showError, t],
  )

  const deleteAllSessions = useCallback(async (): Promise<void> => {
    try {
      const updatedSessions = await window.app.deleteAllSessions(speechLanguage)
      appStore.setSessions(updatedSessions)
      if (updatedSessions[0]) {
        appStore.setCurrentSession(await window.app.getSession(updatedSessions[0].id))
      }
    } catch (error) {
      logger.error('Sessions could not be deleted.', error)
      showError(t('errors.generic'))
    }
  }, [showError, speechLanguage, t])

  const exportSession = useCallback(
    async (id: string, format: SessionFormat): Promise<void> => {
      try {
        if (
          await window.app.exportSession(
            id,
            format,
            t('transcript.export'),
            translationEnabled,
            translationProvider,
            translationTargetLanguage,
          )
        ) {
          showSuccess(t('transcript.exported'))
        }
      } catch (error) {
        logger.error('Session could not be exported.', error)
        showError(t('errors.generic'))
      }
    },
    [showError, showSuccess, t, translationEnabled, translationProvider, translationTargetLanguage],
  )

  return {
    createSession,
    deleteAllSessions,
    deleteSession,
    exportSession,
    openSession,
    renameSession,
  }
}
