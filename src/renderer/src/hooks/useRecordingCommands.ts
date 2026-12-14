import type { AudioSource } from '@shared/types'
import { useCallback, useRef } from 'react'
import { captureService } from '@renderer/audio/AudioCaptureService'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { useToast } from '@renderer/ui/Toast'
import { toSessionSummary } from '@renderer/utils/formatters'
import { isTranscriptionProviderReady } from '@renderer/utils/transcriptionReadiness'
import { useTranslation } from './useTranslation'

interface RecordingAttempt {
  backendReady: boolean
  cancelled: boolean
}

const logger = createRendererLogger('RecordingCommands')
const MAX_PRECONNECT_FRAMES = 20
let activeAttempt: RecordingAttempt | null = null
let microphoneToggleInFlight = false

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const useRecordingCommands = () => {
  const settings = useAppSelector((state) => state.settings)
  const platform = useAppSelector((state) => state.platform)
  const currentSessionId = useAppSelector((state) => state.currentSession?.id ?? null)
  const providerReady = useAppSelector(isTranscriptionProviderReady)
  const { showError, showWarning } = useToast()
  const { t } = useTranslation()
  const lastLevelTime = useRef<Record<string, number>>({})

  const startRecording = useCallback(async (): Promise<void> => {
    if (activeAttempt) return
    if (!providerReady) {
      appStore.setSettingsSection('transcription')
      appStore.setPage('settings')
      showWarning(
        settings.transcriptionProvider === 'local'
          ? t('notices.localModelRequired')
          : t('notices.transcriptionApiKeyRequired', {
              provider: t(`settings.transcriptionProviders.${settings.transcriptionProvider}`),
            }),
      )
      return
    }
    if (!settings.microphoneEnabled && !settings.speakerEnabled) {
      showWarning(t('notices.microphoneRequired'))
      return
    }

    const sessionSettings = {
      ...settings,
      speakerEnabled: (platform === 'win32' || platform === 'linux') && settings.speakerEnabled,
    }
    const sources: AudioSource[] = []
    if (sessionSettings.microphoneEnabled) sources.push('microphone')
    if (sessionSettings.speakerEnabled) sources.push('speaker')
    const pendingFrames = new Map(sources.map((source) => [source, [] as ArrayBuffer[]] as const))
    const attempt: RecordingAttempt = { backendReady: false, cancelled: false }
    let captureStarted = false
    activeAttempt = attempt
    appStore.setSessionState({ state: 'connecting' })

    try {
      await captureService.start({
        sources,
        microphoneDeviceId: sessionSettings.microphoneDeviceId,
        speakerDeviceId: sessionSettings.speakerDeviceId,
        platform,
        onFrame: (source, samples) => {
          if (attempt.cancelled) return
          if (attempt.backendReady) {
            window.app.sendAudio(source, samples)
            return
          }
          const frames = pendingFrames.get(source)
          if (!frames) return
          if (frames.length >= MAX_PRECONNECT_FRAMES) frames.shift()
          frames.push(samples)
        },
        onLevel: (source, level) => {
          const now = performance.now()
          if (now - (lastLevelTime.current[source] ?? 0) < 100) return
          lastLevelTime.current[source] = now
          appStore.setAudioLevel(source, level)
        },
        onDiagnostic: (messageText, details) => logger.debug(messageText, details),
      })
      captureStarted = true
      if (attempt.cancelled) return

      const result = await window.app.startSession({
        settings: sessionSettings,
        ...(currentSessionId ? { sessionId: currentSessionId } : {}),
      })
      if (attempt.cancelled) {
        await window.app.stopSession()
        return
      }

      appStore.setCurrentSession(result.session)
      attempt.backendReady = true
      for (const source of result.activeSources) {
        const frames = pendingFrames.get(source) ?? []
        frames.forEach((samples) => {
          window.app.sendAudio(source, samples)
        })
        frames.length = 0
      }
    } catch (error) {
      await captureService.stop()
      await window.app.stopSession().catch(() => null)
      appStore.setSessionState({ state: 'idle' })
      if (activeAttempt === attempt) activeAttempt = null
      if (!attempt.cancelled) {
        logger.error(
          captureStarted
            ? 'Transcription session failed to start.'
            : 'Audio capture failed to start.',
          error,
        )
        const errorKey = captureStarted ? 'errors.sessionStartDetails' : 'errors.captureDetails'
        showError(t(errorKey, { details: errorText(error) }))
      }
    } finally {
      if (attempt.cancelled && activeAttempt === attempt) activeAttempt = null
    }
  }, [currentSessionId, platform, providerReady, settings, showError, showWarning, t])

  const stopRecording = useCallback(async (): Promise<void> => {
    const attempt = activeAttempt
    if (attempt) attempt.cancelled = true
    activeAttempt = null
    appStore.setSessionState({
      state: 'stopping',
      ...(currentSessionId ? { sessionId: currentSessionId } : {}),
    })
    try {
      await captureService.stop()
      const sessionDoc = await window.app.stopSession()
      if (!sessionDoc) return
      appStore.setCurrentSession(sessionDoc)
      appStore.replaceSessionSummary(toSessionSummary(sessionDoc))
    } catch (error) {
      logger.error('Recording failed to stop cleanly.', error)
      showError(t('errors.generic'))
    } finally {
      appStore.setSessionState({ state: 'idle' })
    }
  }, [currentSessionId, showError, t])

  const toggleMicrophone = useCallback(async (): Promise<void> => {
    if (microphoneToggleInFlight) return
    const currentState = appStore.getState()
    const state = currentState.session.state
    if (state === 'connecting' || state === 'stopping') return
    const nextEnabled = !currentState.settings.microphoneEnabled
    microphoneToggleInFlight = true
    try {
      if (state === 'idle') {
        const saved = await window.app.saveSettings({ microphoneEnabled: nextEnabled })
        appStore.setSettings(saved)
        return
      }
      if (!nextEnabled) {
        await captureService.disableSource('microphone')
        appStore.clearSourceLiveState('microphone')
        const saved = await window.app.saveSettings({ microphoneEnabled: false })
        appStore.setSettings(saved)
        return
      }
      const saved = await window.app.saveSettings({ microphoneEnabled: true })
      appStore.setSettings(saved)
      try {
        await captureService.enableMicrophone(saved.microphoneDeviceId)
      } catch (captureError) {
        const reverted = await window.app
          .saveSettings({ microphoneEnabled: false })
          .catch(() => null)
        if (reverted) appStore.setSettings(reverted)
        appStore.clearSourceLiveState('microphone')
        logger.error('Microphone capture failed to resume.', captureError)
        showError(t('errors.captureDetails', { details: errorText(captureError) }))
      }
    } catch (error) {
      logger.error('Microphone state could not be updated.', error)
      showError(t('errors.runtimeDetails', { details: errorText(error) }))
    } finally {
      microphoneToggleInFlight = false
    }
  }, [showError, t])

  return { startRecording, stopRecording, toggleMicrophone }
}
