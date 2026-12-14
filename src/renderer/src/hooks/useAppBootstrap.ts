import type { LocalModelOperationEvent } from '@shared/localTranscription'
import { useEffect, useRef } from 'react'
import { translate } from '@renderer/i18n'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { useToast } from '@renderer/ui/Toast'

const logger = createRendererLogger('AppBootstrap')

export const useAppBootstrap = (): void => {
  const initialized = useAppSelector((state) => state.initialized)
  const sessionsSidebarOpen = useAppSelector((state) => state.sessionsSidebarOpen)
  const sessionsSidebarWidth = useAppSelector((state) => state.sessionsSidebarWidth)
  const compactMode = useAppSelector((state) => state.compactMode)
  const toast = useToast()
  const toastRef = useRef(toast)

  useEffect(() => {
    toastRef.current = toast
  }, [toast])

  useEffect(() => {
    if (!initialized) return
    void window.app
      .setSidebarState({
        open: sessionsSidebarOpen,
        compact: compactMode,
        width: sessionsSidebarWidth,
      })
      .catch((error: unknown) => {
        logger.warn('Sessions sidebar state could not be persisted.', error)
      })
  }, [initialized, sessionsSidebarOpen, sessionsSidebarWidth, compactMode])

  useEffect(() => {
    let active = true
    const pendingLocalOperations = new Map<string, LocalModelOperationEvent>()
    let localOperationTimer: number | null = null

    const publishLocalOperation = (event: LocalModelOperationEvent): void => {
      pendingLocalOperations.set(event.modelId, event)
      if (localOperationTimer !== null) return
      localOperationTimer = window.setTimeout(() => {
        localOperationTimer = null
        const operations = [...pendingLocalOperations.values()]
        pendingLocalOperations.clear()
        operations.forEach((operation) => {
          appStore.setLocalModelOperation(operation)
        })
      }, 16)
    }

    const cleanup = [
      window.app.onSessionState((event) => appStore.setSessionState(event)),
      window.app.onTranscriptResult((event) => appStore.receiveTranscriptResult(event)),
      window.app.onTranslationResult((event) => appStore.receiveTranslationResult(event)),
      window.app.onUpdateState((event) => appStore.setUpdateState(event)),
      window.app.onLocalModelOperation(publishLocalOperation),
      window.app.onLocalEngineState((event) => appStore.setLocalEngineState(event)),
      window.app.onLocalModelsChanged((models) => appStore.setLocalModels(models)),
      window.app.onSettingsOpenRequested(() => appStore.setPage('settings')),
      window.app.onError((event) => {
        logger.error('Main process reported an application error.', event.message)
        const locale = appStore.getState().settings.uiLanguage
        toastRef.current.showError(
          translate(locale, 'errors.runtimeDetails', { details: event.message }),
        )
      }),
    ]

    void window.app
      .bootstrap()
      .then((payload) => {
        if (!active) return
        appStore.hydrate(payload)
        document.documentElement.lang = payload.settings.uiLanguage
        if (payload.settings.transcriptionProvider === 'deepgram') {
          void window.app
            .getDeepgramModels()
            .then((models) => {
              if (active) appStore.setDeepgramModels(models)
            })
            .catch(() => undefined)
        } else if (payload.settings.transcriptionProvider === 'openrouter') {
          void window.app
            .getOpenRouterModels()
            .then((models) => {
              if (active) appStore.setOpenRouterModels(models)
            })
            .catch(() => undefined)
        } else if (payload.settings.transcriptionProvider === 'local') {
          void window.app
            .getLocalModels()
            .then((models) => {
              if (active) appStore.setLocalModels(models)
            })
            .catch(() => undefined)
        }
      })
      .catch((error: unknown) => {
        logger.error('Renderer bootstrap failed.', error)
        toastRef.current.showError(translate('en', 'errors.generic'))
      })

    return () => {
      active = false
      if (localOperationTimer !== null) window.clearTimeout(localOperationTimer)
      pendingLocalOperations.clear()
      cleanup.forEach((unsubscribe) => {
        unsubscribe()
      })
    }
  }, [])
}
