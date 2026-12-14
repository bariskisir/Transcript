import { Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './Button.module.css'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger' | 'danger-soft' | 'ghost' | 'dashed'
  size?: 'sm' | 'md'
  active?: boolean
  loading?: boolean
  block?: boolean
  icon?: ReactNode
}

export const Button = ({
  variant = 'default',
  size = 'md',
  active = false,
  loading = false,
  block = false,
  icon,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps): React.JSX.Element => {
  const iconOnly = children === undefined || children === null
  const classes = [
    styles.button,
    size === 'sm' ? styles.sm : '',
    variant === 'primary' ? styles.primary : '',
    variant === 'danger' ? styles.danger : '',
    variant === 'danger-soft' ? styles.dangerSoft : '',
    variant === 'ghost' ? styles.ghost : '',
    variant === 'dashed' ? styles.dashed : '',
    active ? styles.active : '',
    iconOnly ? styles.iconOnly : '',
    block ? styles.block : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 size={14} className={styles.spinner} /> : icon}
      {children}
    </button>
  )
}
