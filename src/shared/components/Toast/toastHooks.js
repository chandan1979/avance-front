import { createContext, useCallback, useContext, useState } from 'react'

export const ToastContext = createContext(null)

const NOOP_API = {
  notify: () => null,
  dismiss: () => {},
  success: () => null,
  error: () => null,
  warning: () => null,
  info: () => null,
}

/** { success, error, warning, info, notify, dismiss } - safe to call even without a provider. */
export const useToast = () => useContext(ToastContext) ?? NOOP_API

/**
 * Drop-in replacement for `useState('')` on a message: [value, setValue].
 * Setting a non-empty string shows it as a toast (every time, even if identical to the previous one);
 * setting '' just clears the stored value. Use type 'success' for success messages.
 */
export function useToastState(type = 'error', initial = '') {
  const { notify } = useToast()
  const [value, setValue] = useState(initial)
  const set = useCallback((next) => {
    setValue(next)
    if (typeof next === 'string' && next.trim()) notify(type, next)
  }, [notify, type])
  return [value, set]
}
