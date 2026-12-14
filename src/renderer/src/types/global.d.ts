import type { TranscriptApi } from '@shared/ipc'

declare global {
  interface Window {
    app: TranscriptApi
  }
}
