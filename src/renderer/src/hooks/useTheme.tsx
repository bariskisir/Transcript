import type { ResolvedTheme, ThemeMode } from '@shared/types'
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useAppSelector } from '@renderer/state/useAppStore'

interface ThemeContextValue {
  mode: ThemeMode
  theme: ResolvedTheme
}

const ThemeContext = createContext<ThemeContextValue>({ mode: 'dark', theme: 'dark' })

const getSystemTheme = (): ResolvedTheme =>
  window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

export const ThemeProvider = ({ children }: PropsWithChildren): React.JSX.Element => {
  const mode = useAppSelector((state) => state.settings.theme)
  const accentColor = useAppSelector((state) => state.settings.accentColor)
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent): void =>
      setSystemTheme(event.matches ? 'dark' : 'light')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const theme = mode === 'system' ? systemTheme : mode

  useEffect(() => {
    document.body.setAttribute('theme-mode', theme)
    document.documentElement.style.colorScheme = theme
    void window.app?.setTheme(theme)
  }, [theme])

  useEffect(() => {
    document.body.setAttribute('accent-color', accentColor)
  }, [accentColor])

  const value = useMemo(() => ({ mode, theme }), [mode, theme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = (): ThemeContextValue => useContext(ThemeContext)
