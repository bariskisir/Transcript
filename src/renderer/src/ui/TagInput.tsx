import { X } from 'lucide-react'
import { useState } from 'react'
import styles from './TagInput.module.css'

interface TagInputProps {
  values: string[]
  placeholder?: string | undefined
  disabled?: boolean
  maxItems?: number
  ariaLabel?: string | undefined
  onChange: (values: string[]) => void
}

export const TagInput = ({
  values,
  placeholder,
  disabled = false,
  maxItems = 100,
  ariaLabel,
  onChange,
}: TagInputProps): React.JSX.Element => {
  const [draft, setDraft] = useState('')

  const commit = (raw: string): void => {
    const pieces = raw
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
    if (pieces.length === 0) return
    const next = [...values]
    for (const piece of pieces) {
      if (next.length >= maxItems) break
      if (!next.includes(piece)) next.push(piece)
    }
    setDraft('')
    if (next.length !== values.length) onChange(next)
  }

  const remove = (item: string): void => {
    onChange(values.filter((candidate) => candidate !== item))
  }

  return (
    <div className={styles.container}>
      {values.map((item) => (
        <span key={item} className={styles.tag}>
          <span className={styles.tagText}>{item}</span>
          <button
            type="button"
            className={styles.removeButton}
            disabled={disabled}
            aria-label={`Remove ${item}`}
            onClick={() => remove(item)}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        type="text"
        className={styles.input}
        value={draft}
        disabled={disabled}
        placeholder={values.length === 0 ? placeholder : undefined}
        aria-label={ariaLabel}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => commit(draft)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault()
            commit(draft)
          } else if (event.key === 'Backspace' && draft === '' && values.length > 0) {
            const last = values.at(-1)
            if (last) remove(last)
          }
        }}
      />
    </div>
  )
}
