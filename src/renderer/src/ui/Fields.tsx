import { Eye, EyeOff, Search, X } from 'lucide-react'
import { type KeyboardEvent, useEffect, useState } from 'react'
import styles from './Field.module.css'

interface TextFieldProps {
  value: string
  placeholder?: string | undefined
  disabled?: boolean
  readOnly?: boolean
  maxLength?: number
  className?: string | undefined
  ariaLabel?: string | undefined
  onChange?: ((value: string) => void) | undefined
  onBlur?: () => void
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
}

export const TextField = ({
  value,
  placeholder,
  disabled = false,
  readOnly = false,
  maxLength,
  className,
  ariaLabel,
  onChange,
  onBlur,
  onKeyDown,
}: TextFieldProps): React.JSX.Element => (
  <input
    type="text"
    className={`${styles.field} ${className ?? ''}`}
    value={value}
    placeholder={placeholder}
    disabled={disabled}
    readOnly={readOnly}
    maxLength={maxLength}
    aria-label={ariaLabel}
    onChange={(event) => onChange?.(event.target.value)}
    onBlur={onBlur}
    onKeyDown={onKeyDown}
  />
)

interface SecretFieldProps {
  value: string
  placeholder?: string | undefined
  disabled?: boolean
  readOnly?: boolean
  className?: string | undefined
  ariaLabel?: string | undefined
  onChange?: ((value: string) => void) | undefined
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
}

export const SecretField = ({
  value,
  placeholder,
  disabled = false,
  readOnly = false,
  className,
  ariaLabel,
  onChange,
  onKeyDown,
}: SecretFieldProps): React.JSX.Element => {
  const [visible, setVisible] = useState(false)

  return (
    <div className={`${styles.secretWrap} ${className ?? ''}`}>
      <input
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        className={`${styles.field} ${styles.secretInput}`}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        aria-label={ariaLabel}
        onChange={(event) => onChange?.(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        className={styles.iconActionButton}
        disabled={disabled}
        tabIndex={-1}
        aria-label={visible ? 'Hide' : 'Show'}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  )
}

interface SearchFieldProps {
  value: string
  placeholder?: string | undefined
  disabled?: boolean
  className?: string | undefined
  ariaLabel?: string | undefined
  onChange: (value: string) => void
}

export const SearchField = ({
  value,
  placeholder,
  disabled = false,
  className,
  ariaLabel,
  onChange,
}: SearchFieldProps): React.JSX.Element => (
  <div className={`${styles.searchWrap} ${className ?? ''}`}>
    <Search size={13} className={styles.searchIcon} />
    <input
      type="text"
      className={`${styles.field} ${styles.searchInput}`}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value)}
    />
    {value && (
      <button
        type="button"
        className={styles.iconActionButton}
        disabled={disabled}
        aria-label="Clear"
        onClick={() => onChange('')}
      >
        <X size={13} />
      </button>
    )}
  </div>
)

interface TextAreaFieldProps {
  value: string
  placeholder?: string | undefined
  disabled?: boolean
  readOnly?: boolean
  rows?: number
  maxLength?: number
  className?: string | undefined
  ariaLabel?: string | undefined
  onChange?: ((value: string) => void) | undefined
  onBlur?: () => void
}

export const TextAreaField = ({
  value,
  placeholder,
  disabled = false,
  readOnly = false,
  rows = 4,
  maxLength,
  className,
  ariaLabel,
  onChange,
  onBlur,
}: TextAreaFieldProps): React.JSX.Element => (
  <textarea
    className={`${styles.textarea} ${className ?? ''}`}
    value={value}
    placeholder={placeholder}
    disabled={disabled}
    readOnly={readOnly}
    rows={rows}
    maxLength={maxLength}
    aria-label={ariaLabel}
    onChange={(event) => onChange?.(event.target.value)}
    onBlur={onBlur}
  />
)

interface NumberFieldProps {
  value: number
  min: number
  max: number
  className?: string | undefined
  disabled?: boolean
  ariaLabel?: string | undefined
  onChange: (value: number) => void
}

export const NumberField = ({
  value,
  min,
  max,
  className,
  disabled = false,
  ariaLabel,
  onChange,
}: NumberFieldProps): React.JSX.Element => {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  const commit = (raw: string): void => {
    const parsed = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(String(value))
      return
    }
    const clamped = Math.min(max, Math.max(min, Math.round(parsed)))
    setDraft(String(clamped))
    if (clamped !== value) onChange(clamped)
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      className={`${styles.field} ${styles.numberField} ${className ?? ''}`}
      value={draft}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => {
        const next = event.target.value
        setDraft(next)
        const parsed = Number(next)
        if (next.trim() !== '' && Number.isFinite(parsed) && parsed >= min && parsed <= max) {
          onChange(Math.round(parsed))
        }
      }}
      onBlur={() => commit(draft)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit(draft)
      }}
    />
  )
}
