import type { CSSProperties } from 'react'
import styles from './Slider.module.css'

interface SliderProps {
  value: number
  min: number
  max: number
  step?: number
  disabled?: boolean
  className?: string | undefined
  ariaLabel?: string | undefined
  formatValue?: ((value: number) => string) | undefined
  onChange: (value: number) => void
  onCommit?: ((value: number) => void) | undefined
}

export const Slider = ({
  value,
  min,
  max,
  step = 0.05,
  disabled = false,
  className,
  ariaLabel,
  formatValue,
  onChange,
  onCommit,
}: SliderProps): React.JSX.Element => {
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0
  const style = { '--slider-percent': `${Math.min(100, Math.max(0, percent))}%` } as CSSProperties

  return (
    <div className={`${styles.sliderWrap} ${className ?? ''}`}>
      <input
        type="range"
        className={styles.range}
        style={style}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(Number(event.target.value))}
        onMouseUp={(event) => onCommit?.(Number((event.target as HTMLInputElement).value))}
        onKeyUp={(event) => onCommit?.(Number((event.target as HTMLInputElement).value))}
      />
      {formatValue && <span className={styles.valueLabel}>{formatValue(value)}</span>}
    </div>
  )
}
