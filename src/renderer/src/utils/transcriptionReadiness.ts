import type { AppState } from '@renderer/state/AppStore'

export const isTranscriptionProviderReady = (state: AppState): boolean => {
  const provider = state.settings.transcriptionProvider
  if (provider !== 'local') return state.hasApiKeys[provider]
  const modelId = state.settings.transcriptionProviderSettings.local.modelId
  return (
    state.localEngineState.state === 'ready' &&
    state.localEngineState.modelId === modelId &&
    state.localModels.some((model) => model.id === modelId && model.isDownloaded)
  )
}
