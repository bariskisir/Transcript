import { useCallback } from 'react'
import { type TranslationKey, type TranslationParams, translate } from '@renderer/i18n'
import { useAppSelector } from '@renderer/state/useAppStore'

export const useTranslation = () => {
  const locale = useAppSelector((state) => state.settings.uiLanguage)
  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams): string => translate(locale, key, params),
    [locale],
  )
  return { t, locale }
}
