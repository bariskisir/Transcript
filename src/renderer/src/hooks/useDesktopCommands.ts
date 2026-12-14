import { useCallback } from 'react'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { useToast } from '@renderer/ui/Toast'
import { useTranslation } from './useTranslation'

const logger = createRendererLogger('DesktopCommands')

export const useDesktopCommands = () => {
  const { showError } = useToast()
  const { t } = useTranslation()

  const openExternal = useCallback(
    async (url: string): Promise<void> => {
      try {
        await window.app.openExternal(url)
      } catch (error) {
        logger.error('External URL could not be opened.', error)
        showError(t('errors.generic'))
      }
    },
    [showError, t],
  )

  const openLogsDirectory = useCallback(async (): Promise<void> => {
    try {
      await window.app.openLogsDirectory()
    } catch (error) {
      logger.error('Log directory could not be opened.', error)
      showError(t('errors.generic'))
    }
  }, [showError, t])

  const checkForUpdates = useCallback(async (): Promise<void> => {
    try {
      await window.app.checkForUpdates()
    } catch (error) {
      logger.error('Application update check failed.', error)
    }
  }, [])

  const installUpdate = useCallback(async (): Promise<void> => {
    try {
      await window.app.installUpdate()
    } catch (error) {
      logger.error('Downloaded application update could not be installed.', error)
      showError(t('errors.generic'))
    }
  }, [showError, t])

  return { checkForUpdates, installUpdate, openExternal, openLogsDirectory }
}
