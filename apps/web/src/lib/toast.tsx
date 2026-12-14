import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type ToastTone = 'ok' | 'info' | 'bad'
interface Toast {
  id: number
  text: string
  tone: ToastTone
}

const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => undefined)

/** Confirmations discrètes : chaque action visible reçoit un accusé de réception. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((text: string, tone: ToastTone = 'ok') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <span className="toast-dot" />
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
