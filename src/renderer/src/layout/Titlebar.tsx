import { WINDOW_OPACITY_LIMITS } from '@shared/constants'
import type { AppSettingsPatch } from '@shared/types'
import {
  Expand,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Shrink,
  Square,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRecordingCommands } from '@renderer/hooks/useRecordingCommands'
import { useSettingsCommands } from '@renderer/hooks/useSettingsCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { Tooltip } from '@renderer/ui/Feedback'
import { Slider } from '@renderer/ui/Slider'
import logoUrl from '../../../../build/icon.svg'
import styles from './Layout.module.css'
import { NavigationActions } from './NavigationActions'
import { WindowControls } from './WindowControls'

interface TitlebarProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const Titlebar = ({ onSettingsChange }: TitlebarProps): React.JSX.Element => {
  const page = useAppSelector((state) => state.page)
  const sidebarOpen = useAppSelector((state) => state.sessionsSidebarOpen)
  const compactMode = useAppSelector((state) => state.compactMode)
  const platform = useAppSelector((state) => state.platform)
  const sessionState = useAppSelector((state) => state.session.state)
  const settings = useAppSelector((state) => state.settings)
  const recordingCommands = useRecordingCommands()
  const settingsCommands = useSettingsCommands()
  const { t } = useTranslation()

  const canStop = sessionState === 'connecting' || sessionState === 'recording'
  const stopping = sessionState === 'stopping'
  const [opacity, setOpacity] = useState(settings.windowOpacity)

  useEffect(() => {
    setOpacity(settings.windowOpacity)
  }, [settings.windowOpacity])

  const previewOpacity = (next: number): void => {
    setOpacity(next)
    void window.app.setWindowOpacity(next).catch(() => undefined)
  }

  const commitOpacity = (next: number): void => {
    const quantized = Math.round(next / WINDOW_OPACITY_LIMITS.step) * WINDOW_OPACITY_LIMITS.step
    void settingsCommands.saveSettings({ windowOpacity: Number(quantized.toFixed(2)) })
  }

  return (
    <header
      className={`${styles.titlebar} ${platform === 'darwin' ? styles.nativeControls : ''} drag-region`}
    >
      <div className={`${styles.topActions} no-drag`}>
        <Tooltip placement="bottom" title={t('nav.sessions')}>
          <Button
            variant="ghost"
            className={styles.titleButton}
            aria-label={t('app.name')}
            icon={<img className={styles.titleLogo} src={logoUrl} alt="" />}
            onClick={() => appStore.setPage('workspace')}
          />
        </Tooltip>

        {page === 'workspace' && (
          <>
            <Tooltip
              placement="bottom"
              title={t(sidebarOpen ? 'sidebar.hideSidebar' : 'sidebar.showSidebar')}
            >
              <Button
                variant="ghost"
                className={styles.titleButton}
                disabled={compactMode}
                aria-label={t(sidebarOpen ? 'sidebar.hideSidebar' : 'sidebar.showSidebar')}
                icon={sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                onClick={() => appStore.setSessionsSidebarOpen(!sidebarOpen)}
              />
            </Tooltip>
            <Tooltip
              placement="bottom"
              title={t(compactMode ? 'controls.fullView' : 'controls.compactView')}
            >
              <Button
                variant="ghost"
                active={compactMode}
                className={styles.titleButton}
                aria-label={t(compactMode ? 'controls.fullView' : 'controls.compactView')}
                icon={compactMode ? <Expand size={15} /> : <Shrink size={15} />}
                onClick={() => appStore.setCompactMode(!compactMode)}
              />
            </Tooltip>

            {compactMode && (
              <>
                <span className={styles.compactDivider} aria-hidden="true" />
                <div className={styles.compactGroup}>
                  <Tooltip
                    placement="bottom"
                    title={canStop ? t('controls.stop') : t('controls.start')}
                  >
                    <Button
                      size="sm"
                      variant={canStop ? 'danger' : 'primary'}
                      loading={stopping}
                      disabled={stopping}
                      icon={
                        canStop ? <Square size={12} fill="currentColor" /> : <Radio size={13} />
                      }
                      onClick={() =>
                        void (canStop
                          ? recordingCommands.stopRecording()
                          : recordingCommands.startRecording())
                      }
                    >
                      {canStop ? t('controls.stopShort') : t('controls.startShort')}
                    </Button>
                  </Tooltip>
                  <Tooltip placement="bottom" title={t('controls.microphone')}>
                    <Button
                      size="sm"
                      active={settings.microphoneEnabled}
                      disabled={sessionState === 'connecting' || sessionState === 'stopping'}
                      aria-label={t('controls.microphone')}
                      aria-pressed={settings.microphoneEnabled}
                      icon={settings.microphoneEnabled ? <Mic size={13} /> : <MicOff size={13} />}
                      onClick={() => void recordingCommands.toggleMicrophone()}
                    />
                  </Tooltip>
                  <Tooltip
                    placement="bottom"
                    title={`${t('settings.windowOpacity')}: ${Math.round(opacity * 100)}%`}
                  >
                    <Slider
                      className={styles.opacitySlider}
                      value={opacity}
                      min={WINDOW_OPACITY_LIMITS.min}
                      max={WINDOW_OPACITY_LIMITS.max}
                      step={WINDOW_OPACITY_LIMITS.step}
                      ariaLabel={t('settings.windowOpacity')}
                      onChange={previewOpacity}
                      onCommit={commitOpacity}
                    />
                  </Tooltip>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <div className={styles.rightActions}>
        {!compactMode && <NavigationActions onSettingsChange={onSettingsChange} />}
        <WindowControls />
      </div>
    </header>
  )
}
