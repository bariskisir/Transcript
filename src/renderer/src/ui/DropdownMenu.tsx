import { Check } from 'lucide-react'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styles from './DropdownMenu.module.css'

export interface MenuItem {
  key: string
  label: string
  icon?: ReactNode
  checked?: boolean
  danger?: boolean
  disabled?: boolean
  dividerBefore?: boolean
  onSelect: () => void
}

interface FloatingMenuProps {
  open: boolean
  anchor: { x: number; y: number } | null
  items: readonly MenuItem[]
  onClose: () => void
}

const VIEWPORT_MARGIN = 8

export const FloatingMenu = ({
  open,
  anchor,
  items,
  onClose,
}: FloatingMenuProps): React.JSX.Element | null => {
  const menuRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!open || !anchor) {
      setPosition(null)
      return
    }
    const menu = menuRef.current
    const width = menu?.offsetWidth ?? 180
    const height = menu?.offsetHeight ?? items.length * 32 + 12
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, anchor.x),
      Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN),
    )
    const top = Math.min(
      Math.max(VIEWPORT_MARGIN, anchor.y),
      Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN),
    )
    setPosition({ left, top })
  }, [anchor, items.length, open])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target as Node | null
      if (target && menuRef.current?.contains(target)) return
      onClose()
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    const handleDismiss = (): void => onClose()

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleDismiss)
    window.addEventListener('scroll', handleDismiss, true)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleDismiss)
      window.removeEventListener('scroll', handleDismiss, true)
    }
  }, [onClose, open])

  if (!open || !anchor) return null

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      className={styles.menu}
      style={{
        left: `${position?.left ?? anchor.x}px`,
        top: `${position?.top ?? anchor.y}px`,
      }}
    >
      {items.map((item) => (
        <div key={item.key}>
          {item.dividerBefore && <div className={styles.divider} />}
          <button
            type="button"
            role="menuitem"
            disabled={item.disabled}
            className={`${styles.item} ${item.checked ? styles.checked : ''} ${item.danger ? styles.danger : ''}`}
            onClick={() => {
              onClose()
              item.onSelect()
            }}
          >
            {item.icon}
            <span className={styles.label}>{item.label}</span>
            {item.checked && <Check size={13} className={styles.checkIcon} />}
          </button>
        </div>
      ))}
    </div>,
    document.body,
  )
}
