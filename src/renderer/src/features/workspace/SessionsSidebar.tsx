import { SIDEBAR_WIDTH_LIMITS } from '@shared/constants'
import type { SessionSummary } from '@shared/types'
import { Download, FileDown, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSessionCommands } from '@renderer/hooks/useSessionCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { FloatingMenu, type MenuItem } from '@renderer/ui/DropdownMenu'
import { EmptyState, Tooltip } from '@renderer/ui/Feedback'
import { TextField } from '@renderer/ui/Fields'
import { ConfirmModal, Modal } from '@renderer/ui/Modal'
import { formatDate, formatDuration } from '@renderer/utils/formatters'
import styles from './SessionsSidebar.module.css'

export const SessionsSidebar = (): React.JSX.Element => {
  const sessions = useAppSelector((state) => state.sessions)
  const currentSession = useAppSelector((state) => state.currentSession)
  const sessionState = useAppSelector((state) => state.session.state)
  const timeFormat = useAppSelector((state) => state.settings.timeFormat)
  const sidebarOpen = useAppSelector((state) => state.sessionsSidebarOpen)
  const sidebarWidth = useAppSelector((state) => state.sessionsSidebarWidth)
  const actions = useSessionCommands()
  const { t } = useTranslation()

  const recordingActive = sessionState !== 'idle'
  const [dragWidth, setDragWidth] = useState<number | null>(null)
  const [renameTarget, setRenameTarget] = useState<SessionSummary | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const [deletingAll, setDeletingAll] = useState(false)
  const [contextMenu, setContextMenu] = useState<{
    anchor: { x: number; y: number }
    items: MenuItem[]
  } | null>(null)

  const displayTitle = (item: SessionSummary): string =>
    item.isDefaultTitle ? t('sessions.newSession') : item.title

  const beginRename = (item: SessionSummary): void => {
    setRenameTarget(item)
    setRenameValue(displayTitle(item))
  }

  const commitRename = async (): Promise<void> => {
    if (!renameTarget || !renameValue.trim()) return
    setRenaming(true)
    const renamed = await actions.renameSession(renameTarget.id, renameValue.trim())
    setRenaming(false)
    if (renamed) setRenameTarget(null)
  }

  const handleDeleteAll = async (): Promise<void> => {
    if (deletingAll) return
    setDeletingAll(true)
    try {
      await actions.deleteAllSessions()
      setConfirmDeleteAll(false)
    } finally {
      setDeletingAll(false)
    }
  }

  const exportAllSessions = async (format: 'txt' | 'json'): Promise<void> => {
    for (const item of sessions) {
      if (item.segmentCount > 0) await actions.exportSession(item.id, format)
    }
  }

  const canDelete = (item: SessionSummary): boolean =>
    !(sessions.length === 1 && item.segmentCount === 0)

  const isSingleEmptySession = sessions.length === 1 && sessions[0]?.segmentCount === 0
  const isDeleteAllDisabled =
    recordingActive || deletingAll || sessions.length === 0 || isSingleEmptySession
  const isExportAllDisabled = recordingActive || sessions.length === 0 || isSingleEmptySession

  const openSessionContextMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: SessionSummary,
  ): void => {
    if (recordingActive) return
    event.preventDefault()
    setContextMenu({
      anchor: { x: event.clientX, y: event.clientY },
      items: [
        {
          key: 'rename',
          icon: <Pencil size={14} />,
          label: t('common.rename'),
          onSelect: () => beginRename(item),
        },
        {
          key: 'export-txt',
          icon: <FileDown size={14} />,
          label: t('sessions.exportTxt'),
          disabled: item.segmentCount === 0,
          dividerBefore: true,
          onSelect: () => void actions.exportSession(item.id, 'txt'),
        },
        {
          key: 'export-json',
          icon: <FileDown size={14} />,
          label: t('sessions.exportJson'),
          disabled: item.segmentCount === 0,
          onSelect: () => void actions.exportSession(item.id, 'json'),
        },
        {
          key: 'export-all-txt',
          icon: <Download size={14} />,
          label: t('sessions.exportTxtAll'),
          disabled: isSingleEmptySession,
          onSelect: () => void exportAllSessions('txt'),
        },
        {
          key: 'export-all-json',
          icon: <Download size={14} />,
          label: t('sessions.exportJsonAll'),
          disabled: isSingleEmptySession,
          onSelect: () => void exportAllSessions('json'),
        },
        {
          key: 'delete',
          icon: <Trash2 size={14} />,
          label: t('common.delete'),
          danger: true,
          disabled: !canDelete(item),
          dividerBefore: true,
          onSelect: () => void actions.deleteSession(item.id),
        },
      ],
    })
  }

  const openExportAllMenu = (event: React.MouseEvent<HTMLButtonElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()
    setContextMenu({
      anchor: { x: rect.left, y: rect.bottom + 4 },
      items: [
        {
          key: 'export-all-txt',
          icon: <Download size={14} />,
          label: t('sessions.exportTxtAll'),
          onSelect: () => void exportAllSessions('txt'),
        },
        {
          key: 'export-all-json',
          icon: <Download size={14} />,
          label: t('sessions.exportJsonAll'),
          onSelect: () => void exportAllSessions('json'),
        },
      ],
    })
  }

  const displayWidth = dragWidth ?? sidebarWidth

  const clampWidth = (raw: number): number => {
    const viewportMax = Math.max(SIDEBAR_WIDTH_LIMITS.min, window.innerWidth - 260)
    const upper = Math.min(SIDEBAR_WIDTH_LIMITS.max, viewportMax)
    return Math.min(upper, Math.max(SIDEBAR_WIDTH_LIMITS.min, Math.round(raw)))
  }

  const beginResize = (event: React.PointerEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const startX = event.clientX
    const startWidth = displayWidth
    let latestWidth = startWidth
    setDragWidth(startWidth)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    const move = (pointerEvent: PointerEvent): void => {
      latestWidth = clampWidth(startWidth + (pointerEvent.clientX - startX))
      setDragWidth(latestWidth)
    }

    const stop = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      setDragWidth(null)
      appStore.setSessionsSidebarWidth(latestWidth)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  return (
    <>
      <aside
        className={`${styles.sidebar} ${sidebarOpen ? '' : styles.collapsed}`}
        style={
          sidebarOpen ? { width: `${displayWidth}px`, flexBasis: `${displayWidth}px` } : undefined
        }
        aria-hidden={!sidebarOpen}
      >
        {sidebarOpen && (
          <>
            <header className={styles.header}>
              <span>{t('nav.sessions')}</span>
              <div className={styles.headerActions}>
                <Tooltip placement="bottom" title={t('sessions.deleteAll')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isDeleteAllDisabled}
                    aria-label={t('sessions.deleteAll')}
                    icon={<Trash2 size={14} />}
                    onClick={() => setConfirmDeleteAll(true)}
                  />
                </Tooltip>
                <Tooltip placement="bottom" title={t('sessions.exportAll')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isExportAllDisabled}
                    aria-label={t('sessions.exportAll')}
                    icon={<Download size={14} />}
                    onClick={openExportAllMenu}
                  />
                </Tooltip>
                <Tooltip placement="bottom" title={t('sessions.newSession')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={recordingActive}
                    aria-label={t('sessions.newSession')}
                    icon={<Plus size={15} />}
                    onClick={() => void actions.createSession()}
                  />
                </Tooltip>
              </div>
            </header>

            <div className={styles.scrollArea}>
              {sessions.length === 0 ? (
                <EmptyState
                  icon={<FileText size={20} />}
                  title={t('sessions.emptyTitle')}
                  description={t('sessions.emptyDescription')}
                />
              ) : (
                <div className={styles.list}>
                  {sessions.map((item) => (
                    <div
                      key={item.id}
                      className={`${styles.item} ${currentSession?.id === item.id ? styles.active : ''}`}
                    >
                      <button
                        type="button"
                        className={styles.openButton}
                        disabled={recordingActive}
                        onClick={() => void actions.openSession(item.id)}
                        onContextMenu={(event) => openSessionContextMenu(event, item)}
                      >
                        <span className={styles.fileIcon}>
                          <FileText size={14} />
                        </span>
                        <span className={styles.itemBody}>
                          <span className={styles.itemTitle}>{displayTitle(item)}</span>
                          <span className={styles.itemMeta}>
                            {formatDate(item.createdAt, timeFormat)} ·{' '}
                            {formatDuration(item.durationMs)}
                          </span>
                        </span>
                      </button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={styles.deleteButton}
                        aria-label={t('common.delete')}
                        disabled={recordingActive || !canDelete(item)}
                        icon={<Trash2 size={13} />}
                        onClick={() => void actions.deleteSession(item.id)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label={t('sidebar.resize')}
              className={`${styles.resizeHandle} ${dragWidth !== null ? styles.resizeHandleActive : ''}`}
              onPointerDown={beginResize}
              onDoubleClick={() => appStore.setSessionsSidebarWidth(SIDEBAR_WIDTH_LIMITS.default)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') {
                  event.preventDefault()
                  appStore.setSessionsSidebarWidth(displayWidth - 12)
                } else if (event.key === 'ArrowRight') {
                  event.preventDefault()
                  appStore.setSessionsSidebarWidth(displayWidth + 12)
                }
              }}
            />
          </>
        )}
      </aside>

      <FloatingMenu
        open={contextMenu !== null}
        anchor={contextMenu?.anchor ?? null}
        items={contextMenu?.items ?? []}
        onClose={() => setContextMenu(null)}
      />

      <Modal
        open={renameTarget !== null}
        title={t('sessions.renameSession')}
        onClose={() => setRenameTarget(null)}
        footer={
          <>
            <Button onClick={() => setRenameTarget(null)} disabled={renaming}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={renaming}
              disabled={!renameValue.trim()}
              onClick={() => void commitRename()}
            >
              {t('common.rename')}
            </Button>
          </>
        }
      >
        <TextField
          value={renameValue}
          maxLength={200}
          placeholder={t('sessions.renameSession')}
          onChange={setRenameValue}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void commitRename()
          }}
        />
      </Modal>

      <ConfirmModal
        open={confirmDeleteAll}
        title={t('sessions.deleteAllConfirmTitle')}
        description={t('sessions.deleteAllConfirmDescription')}
        confirmLabel={t('sessions.deleteAll')}
        cancelLabel={t('common.cancel')}
        danger
        loading={deletingAll}
        onConfirm={() => void handleDeleteAll()}
        onCancel={() => setConfirmDeleteAll(false)}
      />
    </>
  )
}
