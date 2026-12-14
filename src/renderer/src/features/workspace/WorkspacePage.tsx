import type { AppSettingsPatch } from '@shared/types'
import { useRecordingCommands } from '@renderer/hooks/useRecordingCommands'
import { useSessionCommands } from '@renderer/hooks/useSessionCommands'
import { useAppSelector } from '@renderer/state/useAppStore'
import { ControlBar } from './ControlBar'
import { SessionsSidebar } from './SessionsSidebar'
import { TranscriptWorkspace } from './TranscriptWorkspace'
import styles from './Workspace.module.css'

interface WorkspacePageProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const WorkspacePage = ({ onSettingsChange }: WorkspacePageProps): React.JSX.Element => {
  const compactMode = useAppSelector((state) => state.compactMode)
  const recordingCommands = useRecordingCommands()
  const sessionCommands = useSessionCommands()

  return (
    <main className={styles.page}>
      {!compactMode && <SessionsSidebar />}
      <div className={styles.main}>
        {!compactMode && (
          <ControlBar
            onSettingsChange={onSettingsChange}
            onStart={recordingCommands.startRecording}
            onStop={recordingCommands.stopRecording}
            onToggleMicrophone={recordingCommands.toggleMicrophone}
          />
        )}
        <TranscriptWorkspace onExport={sessionCommands.exportSession} />
      </div>
    </main>
  )
}
