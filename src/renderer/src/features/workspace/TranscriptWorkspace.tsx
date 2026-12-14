import { SESSION_FORMATS } from '@shared/constants'
import type { SessionFormat } from '@shared/types'
import { AudioLines, Download, GripHorizontal, Languages } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { FloatingMenu } from '@renderer/ui/DropdownMenu'
import styles from './TranscriptWorkspace.module.css'

interface TranscriptWorkspaceProps {
  onExport: (id: string, format: SessionFormat) => Promise<void>
}

export const TranscriptWorkspace = ({ onExport }: TranscriptWorkspaceProps): React.JSX.Element => {
  const transcript = useAppSelector((state) => state.currentSession)
  const interim = useAppSelector((state) => state.interim)
  const sessionState = useAppSelector((state) => state.session.state)
  const compactMode = useAppSelector((state) => state.compactMode)
  const settings = useAppSelector((state) => state.settings)
  const sourceScrollRef = useRef<HTMLDivElement>(null)
  const translationScrollRef = useRef<HTMLDivElement>(null)
  const panesRef = useRef<HTMLDivElement>(null)
  const [hoveredTranslationId, setHoveredTranslationId] = useState<string | null>(null)
  const [splitRatio, setSplitRatio] = useState(0.5)
  const [exportMenuAnchor, setExportMenuAnchor] = useState<{ x: number; y: number } | null>(null)
  const { t, locale } = useTranslation()

  const handleDividerPointerDown = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    const container = panesRef.current
    if (!container) return
    const onMove = (moveEvent: PointerEvent): void => {
      const rect = container.getBoundingClientRect()
      const ratio = Math.max(0.15, Math.min(0.85, (moveEvent.clientY - rect.top) / rect.height))
      setSplitRatio(ratio)
    }
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    document.body.style.cursor = 'row-resize'
    document.body.style.userSelect = 'none'
  }, [])

  const finalText = useMemo(
    () =>
      transcript?.segments
        .map((segment) => segment.text.trim())
        .filter(Boolean)
        .join(' ') ?? '',
    [transcript?.segments],
  )
  const translations = useMemo(
    () =>
      [...(transcript?.translations ?? [])]
        .filter(
          (translation) =>
            translation.provider === settings.translationProvider &&
            translation.targetLanguage === settings.translationTargetLanguage,
        )
        .sort((left, right) => left.sourceStartIndex - right.sourceStartIndex),
    [settings.translationProvider, settings.translationTargetLanguage, transcript?.translations],
  )
  const translatedText = translations.map((translation) => translation.text.trim()).join(' ')
  const liveText = [finalText, interim.microphone, interim.speaker].filter(Boolean).join(' ')
  const translationEnabled = settings.translationEnabled
  const targetLanguageName = useMemo(() => {
    if (!translationEnabled) return ''
    const names = new Intl.DisplayNames([locale, 'en'], { type: 'language' })
    return names.of(settings.translationTargetLanguage) ?? settings.translationTargetLanguage
  }, [locale, settings.translationTargetLanguage, translationEnabled])

  useEffect(() => {
    if (liveText && sourceScrollRef.current) {
      sourceScrollRef.current.scrollTop = sourceScrollRef.current.scrollHeight
    }
  }, [liveText])

  useEffect(() => {
    if (translatedText && translationScrollRef.current) {
      translationScrollRef.current.scrollTop = translationScrollRef.current.scrollHeight
    }
  }, [translatedText])

  const renderMappedSourceText = (): React.ReactNode[] => {
    const nodes: React.ReactNode[] = []
    let cursor = 0

    translations.forEach((translation) => {
      const start = translation.sourceStartIndex
      const end = translation.sourceEndIndex
      if (start < cursor || end <= start || end > finalText.length) return
      if (start > cursor) nodes.push(finalText.slice(cursor, start))
      nodes.push(
        <mark
          className={`${styles.mappedSentence} ${hoveredTranslationId === translation.id ? styles.highlightedSentence : ''}`}
          key={translation.id}
          onMouseEnter={() => setHoveredTranslationId(translation.id)}
          onMouseLeave={() => setHoveredTranslationId(null)}
        >
          {finalText.slice(start, end)}
        </mark>,
      )
      cursor = end
    })

    if (cursor < finalText.length) nodes.push(finalText.slice(cursor))
    return nodes
  }

  return (
    <section className={styles.workspace}>
      <div ref={panesRef} className={styles.panes}>
        <div
          ref={sourceScrollRef}
          className={styles.transcriptScroll}
          style={translationEnabled ? { flex: splitRatio } : { flex: 1 }}
        >
          {!liveText ? (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>
                <AudioLines size={22} />
              </div>
              <h2>{t('transcript.emptyTitle')}</h2>
              <p>{t('transcript.emptyDescription')}</p>
            </div>
          ) : (
            <div className={styles.transcriptBody}>
              <p className={styles.continuousText}>
                {renderMappedSourceText()}
                {finalText && (interim.microphone || interim.speaker) ? ' ' : ''}
                {(['microphone', 'speaker'] as const).map((source) =>
                  interim[source] ? (
                    <span className={styles.interimText} key={source}>
                      {interim[source].trim()}{' '}
                    </span>
                  ) : null,
                )}
              </p>
            </div>
          )}
        </div>

        {translationEnabled && (
          <>
            <button
              type="button"
              className={styles.translationDivider}
              aria-label={t('transcript.translationTo', { language: targetLanguageName })}
              onPointerDown={handleDividerPointerDown}
            >
              <GripHorizontal size={12} />
              <Languages size={13} />
              <span>{t('transcript.translationTo', { language: targetLanguageName })}</span>
            </button>
            <div
              ref={translationScrollRef}
              className={`${styles.transcriptScroll} ${styles.translationPane}`}
              style={{ flex: 1 - splitRatio }}
            >
              {translations.length === 0 ? (
                <div className={styles.translationEmpty}>{t('transcript.translationWaiting')}</div>
              ) : (
                <div className={styles.transcriptBody}>
                  <p className={styles.continuousText}>
                    {translations.map((translation, index) => (
                      <span key={translation.id}>
                        {index > 0 ? ' ' : ''}
                        <mark
                          className={`${styles.mappedSentence} ${hoveredTranslationId === translation.id ? styles.highlightedSentence : ''}`}
                          onMouseEnter={() => setHoveredTranslationId(translation.id)}
                          onMouseLeave={() => setHoveredTranslationId(null)}
                        >
                          {translation.text.trim()}
                        </mark>
                      </span>
                    ))}
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {!compactMode && (
        <footer className={styles.footer}>
          <span
            className={`${styles.status} ${
              sessionState === 'recording'
                ? styles.statusRecording
                : sessionState === 'connecting'
                  ? styles.statusConnecting
                  : ''
            }`}
          >
            <span className={styles.statusDot} />
            {t(`status.${sessionState}`)}
          </span>
          <span>{t('transcript.segments', { count: transcript?.segments.length ?? 0 })}</span>
          <span className={styles.footerSpacer} />
          {transcript && transcript.segments.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              icon={<Download size={13} />}
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                setExportMenuAnchor({ x: rect.left, y: rect.top - 78 })
              }}
            >
              {t('transcript.export')}
            </Button>
          )}
        </footer>
      )}

      <FloatingMenu
        open={exportMenuAnchor !== null}
        anchor={exportMenuAnchor}
        onClose={() => setExportMenuAnchor(null)}
        items={SESSION_FORMATS.map((format) => ({
          key: format,
          label: t('transcript.exportAs', { format: format.toUpperCase() }),
          onSelect: () => {
            if (transcript) void onExport(transcript.id, format)
          },
        }))}
      />
    </section>
  )
}
