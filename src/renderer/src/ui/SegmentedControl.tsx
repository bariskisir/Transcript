import type { ReactNode } from 'react'
import styles from './SegmentedControl.module.css'

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  disabled?: boolean | undefined
}

interface SegmentedControlProps<T extends string> {
  value: T
  options: readonly SegmentedOption<T>[]
  block?: boolean
  size?: 'sm' | 'md'
  disabled?: boolean
  onChange: (value: T) => void
}

export const SegmentedControl = <T extends string>({
  value,
  options,
  block = false,
  size = 'md',
  disabled = false,
  onChange,
}: SegmentedControlProps<T>): React.JSX.Element => (
  <fieldset
    className={`${styles.group} ${block ? styles.block : ''} ${size === 'sm' ? styles.sm : ''}`}
  >
    {options.map((option) => {
      const selected = option.value === value
      return (
        <button
          key={option.value}
          type="button"
          disabled={disabled || option.disabled}
          aria-pressed={selected}
          className={`${styles.option} ${selected ? styles.selected : ''}`}
          onClick={() => {
            if (!selected) onChange(option.value)
          }}
        >
          {option.label}
        </button>
      )
    })}
  </fieldset>
)
