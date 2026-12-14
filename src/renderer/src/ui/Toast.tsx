import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { createContext, type PropsWithChildren, useCallback, useContext, useState } from 'react'
import styles from './Toast.module.css'

type ToastKind = 'error' | 'warning' | 'success' | 'info'

interface ToastMessage {
  id: number
  text: string
  kind: ToastKind
}

export interface ToastContextValue {
  showError(text: string): void
  showWarning(text: string): void
  showSuccess(text: string): void
  showInfo(text: string): void
}

const ToastContext = createContext<ToastContextValue>({
  showError: () => undefined,
  showWarning: () => undefined,
  showSuccess: () => undefined,
  showInfo: () => undefined,
})

let nextToastId = 1

export const ToastProvider = ({ children }: PropsWithChildren): React.JSX.Element => {
  const [messages, setMessages] = useState<ToastMessage[]>([])

  const enqueue = useCallback((kind: ToastKind, text: string): void => {
    const id = nextToastId++
    setMessages((current) => [...current, { id, text, kind }])
    setTimeout(
      () => {
        setMessages((current) => current.filter((item) => item.id !== id))
      },
      kind === 'error' ? 4_000 : kind === 'warning' ? 3_200 : 2_400,
    )
  }, [])

  const showError = useCallback((text: string): void => enqueue('error', text), [enqueue])
  const showWarning = useCallback((text: string): void => enqueue('warning', text), [enqueue])
  const showSuccess = useCallback((text: string): void => enqueue('success', text), [enqueue])
  const showInfo = useCallback((text: string): void => enqueue('info', text), [enqueue])

  return (
    <ToastContext.Provider value={{ showError, showWarning, showSuccess, showInfo }}>
      {children}
      {messages.length > 0 && (
        <div className={styles.viewport} role="status" aria-live="polite">
          {messages.map((item) => (
            <div key={item.id} className={`${styles.toast} ${styles[item.kind]}`}>
              {item.kind === 'error' ? (
                <AlertCircle size={14} className={styles.errorIcon} />
              ) : item.kind === 'warning' ? (
                <AlertTriangle size={14} className={styles.warningIcon} />
              ) : item.kind === 'success' ? (
                <CheckCircle2 size={14} className={styles.successIcon} />
              ) : (
                <Info size={14} className={styles.infoIcon} />
              )}
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export const useToast = (): ToastContextValue => useContext(ToastContext)
