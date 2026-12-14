import styles from './Switch.module.css'

interface SwitchProps {
  checked: boolean
  size?: 'sm' | 'md'
  disabled?: boolean
  ariaLabel?: string | undefined
  onChange: (checked: boolean) => void
}

export const Switch = ({
  checked,
  size = 'md',
  disabled = false,
  ariaLabel,
  onChange,
}: SwitchProps): React.JSX.Element => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    className={`${styles.switch} ${size === 'sm' ? styles.sm : ''} ${checked ? styles.checked : ''}`}
    onClick={() => onChange(!checked)}
  >
    <span className={styles.thumb} />
  </button>
)
