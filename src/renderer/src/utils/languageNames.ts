import type { AppLocale } from '@shared/types'

export const formatLanguageName = (code: string, locale: AppLocale, autoLabel?: string): string => {
  if (code === 'auto') return autoLabel ?? 'Auto-detect'
  if (code === 'multi') return 'Multilingual'
  try {
    const displayNames = new Intl.DisplayNames([locale], { type: 'language' })
    const name = displayNames.of(code)
    if (name && name.toLowerCase() !== code.toLowerCase()) {
      return `${name.charAt(0).toUpperCase()}${name.slice(1)} (${code})`
    }
  } catch {
    return code.toUpperCase()
  }
  return code.toUpperCase()
}

export const formatShortLanguageTag = (code: string, autoLabel?: string): string => {
  if (code === 'auto') return autoLabel ?? 'Auto'
  if (code === 'multi') return 'Multi'
  return code.toUpperCase()
}
