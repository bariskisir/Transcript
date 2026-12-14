import type { AppSettingsPatch, ThemeMode } from '@shared/types'
import { Monitor, Moon, Pin, PinOff, Settings, Sun } from 'lucide-react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { Tooltip } from '@renderer/ui/Feedback'
import styles from './Layout.module.css'

interface NavigationActionsProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
}

export const NavigationActions = ({
  onSettingsChange,
}: NavigationActionsProps): React.JSX.Element => {
  const page = useAppSelector((state) => state.page)
  const theme = useAppSelector((state) => state.settings.theme)
  const alwaysOnTop = useAppSelector((state) => state.settings.alwaysOnTop)
  const { t } = useTranslation()

  const themeIcon = (): React.JSX.Element => {
    if (theme === 'light') return <Sun size={15} />
    if (theme === 'dark') return <Moon size={15} />
    return <Monitor size={15} />
  }

  return (
    <div className={`${styles.navActions} no-drag`}>
      <Tooltip placement="bottom" title={t('settings.alwaysOnTop')}>
        <Button
          variant="ghost"
          active={alwaysOnTop}
          aria-label={t('settings.alwaysOnTop')}
          icon={alwaysOnTop ? <Pin size={15} /> : <PinOff size={15} />}
          onClick={() => void onSettingsChange({ alwaysOnTop: !alwaysOnTop })}
        />
      </Tooltip>
      <Tooltip placement="bottom" title={t(`themes.${theme}`)}>
        <Button
          variant="ghost"
          aria-label={t(`themes.${theme}`)}
          icon={themeIcon()}
          onClick={() => void onSettingsChange({ theme: NEXT_THEME[theme] })}
        />
      </Tooltip>
      <Tooltip placement="bottom" title={t('nav.settings')}>
        <Button
          variant="ghost"
          active={page === 'settings'}
          aria-label={t('nav.settings')}
          icon={<Settings size={15} />}
          onClick={() => appStore.setPage(page === 'settings' ? 'workspace' : 'settings')}
        />
      </Tooltip>
    </div>
  )
}
