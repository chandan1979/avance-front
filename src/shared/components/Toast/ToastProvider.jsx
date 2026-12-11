import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './Toast.css'
import { ToastContext } from './toastHooks'

// App-wide toast notifications. Every success / error / info message is shown here, top right.
const DURATION = { success: 4000, info: 4000, warning: 6000, error: 6000 }
const HOVER_RESUME = 2000
const MAX_TOASTS = 5
const ICONS = { success: '✓', error: '!', warning: '!', info: 'i' }

let nextToastId = 1

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const toastsRef = useRef([])
  const timers = useRef(new Map())

  const commit = useCallback((next) => {
    toastsRef.current = next
    setToasts(next)
  }, [])

  const clearTimer = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
  }, [])

  const dismiss = useCallback((id) => {
    clearTimer(id)
    commit(toastsRef.current.filter((toast) => toast.id !== id))
  }, [clearTimer, commit])

  const schedule = useCallback((id, duration) => {
    clearTimer(id)
    if (duration > 0) timers.current.set(id, setTimeout(() => dismiss(id), duration))
  }, [clearTimer, dismiss])

  const notify = useCallback((type, message, { duration, action } = {}) => {
    const text = String(message ?? '').trim()
    if (!text) return null
    const ms = duration ?? DURATION[type] ?? 5000
    const existing = toastsRef.current.find((toast) => toast.type === type && toast.message === text)
    if (existing) {
      // The same message is already on screen: keep one toast and restart its timer.
      commit(toastsRef.current.map((toast) => (toast.id === existing.id ? { ...toast, action, bump: toast.bump + 1 } : toast)))
      schedule(existing.id, ms)
      return existing.id
    }
    const id = nextToastId++
    const next = [...toastsRef.current, { id, type, message: text, action, bump: 0 }]
    next.slice(0, Math.max(0, next.length - MAX_TOASTS)).forEach((old) => clearTimer(old.id))
    commit(next.slice(-MAX_TOASTS))
    schedule(id, ms)
    return id
  }, [clearTimer, commit, schedule])

  useEffect(() => {
    const activeTimers = timers.current
    return () => activeTimers.forEach((timer) => clearTimeout(timer))
  }, [])

  const api = useMemo(() => ({
    notify,
    dismiss,
    success: (message, options) => notify('success', message, options),
    error: (message, options) => notify('error', message, options),
    warning: (message, options) => notify('warning', message, options),
    info: (message, options) => notify('info', message, options),
  }), [notify, dismiss])

  return <ToastContext.Provider value={api}>
    {children}
    {createPortal(
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => <div
          key={toast.id}
          className={`toast toast-${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
          onMouseEnter={() => clearTimer(toast.id)}
          onMouseLeave={() => schedule(toast.id, HOVER_RESUME)}
        >
          <span className="toast-icon" aria-hidden="true">{ICONS[toast.type] ?? 'i'}</span>
          <p className="toast-message">{toast.message}</p>
          {toast.action && <button type="button" className="toast-action" onClick={() => { toast.action.onClick?.(); dismiss(toast.id) }}>{toast.action.label}</button>}
          <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>×</button>
        </div>)}
      </div>,
      document.body,
    )}
  </ToastContext.Provider>
}
