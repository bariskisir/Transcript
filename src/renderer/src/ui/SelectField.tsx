import { ChevronDown, Search } from 'lucide-react'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import styles from './Field.module.css'

export interface SelectOption<T extends string> {
  value: T
  label: string
  searchText?: string | undefined
  disabled?: boolean | undefined
}

interface SelectFieldProps<T extends string, O extends SelectOption<T> = SelectOption<T>> {
  value: T | ''
  options: readonly O[]
  placeholder?: string | undefined
  size?: 'sm' | 'md'
  className?: string | undefined
  disabled?: boolean
  ariaLabel?: string | undefined
  searchable?: boolean
  searchPlaceholder?: string | undefined
  emptyLabel?: string | undefined
  popupMinWidth?: number | undefined
  popupAnchorRef?: React.RefObject<HTMLElement | null> | undefined
  filterOption?: ((query: string, option: O) => boolean) | undefined
  sortOptions?: ((query: string, left: O, right: O) => number) | undefined
  renderOption?: ((option: O, selected: boolean) => ReactNode) | undefined
  renderSelected?: ((option: O) => ReactNode) | undefined
  onChange: (value: T) => void
}

interface PopupPosition {
  left: number
  width: number
  top?: number
  bottom?: number
}

const POPUP_GAP = 4
const POPUP_MAX_HEIGHT = 300
const VIEWPORT_MARGIN = 8

export const SelectField = <T extends string, O extends SelectOption<T> = SelectOption<T>>({
  value,
  options,
  placeholder,
  size = 'md',
  className,
  disabled = false,
  ariaLabel,
  searchable = false,
  searchPlaceholder,
  emptyLabel = 'No matching options',
  popupMinWidth,
  popupAnchorRef,
  filterOption,
  sortOptions,
  renderOption,
  renderSelected,
  onChange,
}: SelectFieldProps<T, O>): React.JSX.Element => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [position, setPosition] = useState<PopupPosition | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  )

  const visibleOptions = useMemo(() => {
    const trimmed = query.trim()
    if (!searchable || !trimmed) return options
    const lowered = trimmed.toLowerCase()
    const filtered = options.filter((option) => {
      if (filterOption) return filterOption(trimmed, option)
      const haystack = `${option.label} ${option.value} ${option.searchText ?? ''}`.toLowerCase()
      return haystack.includes(lowered)
    })
    if (sortOptions) {
      return [...filtered].sort((left, right) => sortOptions(trimmed, left, right))
    }
    return filtered
  }, [filterOption, options, query, searchable, sortOptions])

  const updatePosition = useCallback(() => {
    const anchor = popupAnchorRef?.current ?? triggerRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const width = Math.max(rect.width, popupMinWidth ?? 0)
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN)
    const left = Math.min(Math.max(VIEWPORT_MARGIN, rect.left), maxLeft)
    const estimatedHeight = Math.min(
      POPUP_MAX_HEIGHT,
      visibleOptions.length * 34 + (searchable ? 46 : 10),
    )
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
    const spaceAbove = rect.top - VIEWPORT_MARGIN
    const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow

    if (placeAbove) {
      setPosition({
        left,
        width,
        bottom: window.innerHeight - rect.top + POPUP_GAP,
      })
      return
    }
    setPosition({
      left,
      width,
      top: rect.bottom + POPUP_GAP,
    })
  }, [popupAnchorRef, popupMinWidth, searchable, visibleOptions.length])

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false)
    setQuery('')
    setHighlightedIndex(-1)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  const openMenu = useCallback(
    (initialIndex?: number) => {
      if (disabled || options.length === 0) return
      const selectedIdx = options.findIndex((option) => option.value === value)
      setHighlightedIndex(initialIndex ?? Math.max(selectedIdx, 0))
      setOpen(true)
    },
    [disabled, options, value],
  )

  const selectIndex = useCallback(
    (index: number) => {
      const option = visibleOptions[index]
      if (!option || option.disabled) return
      if (option.value !== value) onChange(option.value)
      closeMenu(true)
    },
    [closeMenu, onChange, value, visibleOptions],
  )

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    if (searchable) {
      requestAnimationFrame(() => searchRef.current?.focus())
    }

    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) return
      closeMenu(false)
    }

    const handleScroll = (event: Event): void => {
      const target = event.target as Node | null
      if (target && popupRef.current?.contains(target)) return
      updatePosition()
    }

    const handleResize = (): void => {
      updatePosition()
    }

    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
    }
  }, [closeMenu, open, searchable, updatePosition])

  useEffect(() => {
    if (!open || highlightedIndex < 0) return
    const item = listRef.current?.children.item(highlightedIndex)
    if (item instanceof HTMLElement) {
      item.scrollIntoView({ block: 'nearest' })
    }
  }, [highlightedIndex, open])

  const handleNavigationKey = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (disabled || options.length === 0) return

    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault()
        closeMenu(true)
      }
      return
    }

    if (event.key === 'Tab') {
      if (open) closeMenu(false)
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else if (visibleOptions.length > 0) {
        setHighlightedIndex((current) => (current + 1) % visibleOptions.length)
      }
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else if (visibleOptions.length > 0) {
        setHighlightedIndex(
          (current) => (current - 1 + visibleOptions.length) % visibleOptions.length,
        )
      }
      return
    }

    if (event.key === 'Home' && open && visibleOptions.length > 0) {
      event.preventDefault()
      setHighlightedIndex(0)
      return
    }

    if (event.key === 'End' && open && visibleOptions.length > 0) {
      event.preventDefault()
      setHighlightedIndex(visibleOptions.length - 1)
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else if (highlightedIndex >= 0) {
        selectIndex(highlightedIndex)
      }
      return
    }

    if (event.key === ' ' && !open) {
      event.preventDefault()
      openMenu()
    }
  }

  return (
    <span className={`${styles.selectWrap} ${className ?? ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.selectTrigger} ${size === 'sm' ? styles.selectTriggerSm : ''}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        data-open={open ? 'true' : undefined}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleNavigationKey}
      >
        <span
          className={`${styles.selectValue} ${!selectedOption ? styles.selectPlaceholder : ''}`}
        >
          {selectedOption
            ? renderSelected
              ? renderSelected(selectedOption)
              : selectedOption.label
            : (placeholder ?? '')}
        </span>
        <ChevronDown size={13} className={styles.chevron} />
      </button>
      {open &&
        position &&
        createPortal(
          <div
            ref={popupRef}
            data-select-popup="true"
            className={styles.selectPopup}
            style={{
              left: `${position.left}px`,
              width: `${position.width}px`,
              ...(position.top !== undefined ? { top: `${position.top}px` } : {}),
              ...(position.bottom !== undefined ? { bottom: `${position.bottom}px` } : {}),
            }}
          >
            {searchable && (
              <div className={styles.selectSearchBox}>
                <Search size={13} className={styles.selectSearchIcon} />
                <input
                  ref={searchRef}
                  type="text"
                  className={styles.selectSearchInput}
                  value={query}
                  placeholder={searchPlaceholder ?? ''}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setHighlightedIndex(0)
                  }}
                  onKeyDown={handleNavigationKey}
                />
              </div>
            )}
            <ul ref={listRef} id={listId} className={styles.selectList}>
              {visibleOptions.length === 0 ? (
                <li className={styles.selectEmpty}>{emptyLabel}</li>
              ) : (
                visibleOptions.map((option, index) => {
                  const selected = option.value === value
                  const highlighted = index === highlightedIndex
                  return (
                    <li key={option.value}>
                      <button
                        type="button"
                        disabled={option.disabled}
                        className={styles.selectOption}
                        aria-current={selected ? 'true' : undefined}
                        data-selected={selected ? 'true' : undefined}
                        data-highlighted={highlighted ? 'true' : undefined}
                        onMouseEnter={() => setHighlightedIndex(index)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectIndex(index)}
                      >
                        {renderOption ? (
                          renderOption(option, selected)
                        ) : (
                          <span className={styles.selectOptionLabel}>{option.label}</span>
                        )}
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </div>,
          document.body,
        )}
    </span>
  )
}
