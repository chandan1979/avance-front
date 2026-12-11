import { useEffect, useState } from 'react'
import AuthPage from '../features/auth/AuthPage'
import AdminLayout from '../layouts/AdminLayout/AdminLayout'
import { authApi } from '../shared/services/api'
import { clearSession, expireSession, getAccessToken, getTokenExpiration, subscribeToSessionExpiry } from '../shared/utils/session'
import { useToast } from '../shared/components/Toast/toastHooks'

const hasStoredToken = () => {
  localStorage.removeItem('remembered_password')
  const oldToken = localStorage.getItem('access_token')
  if (oldToken) {
    if (!sessionStorage.getItem('access_token')) {
      for (const key of ['access_token', 'user_role', 'user_data']) {
        const value = localStorage.getItem(key)
        if (value !== null) sessionStorage.setItem(key, value)
      }
    }
    localStorage.removeItem('access_token')
    localStorage.removeItem('user_role')
    localStorage.removeItem('user_data')
  }
  const token = getAccessToken()
  if (!token) return false
  if (getTokenExpiration(token) > Date.now()) return true
  clearSession()
  return false
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(hasStoredToken)
  const toast = useToast()

  useEffect(() => {
    if (!isAuthenticated) return undefined
    const unsubscribe = subscribeToSessionExpiry(() => {
      setIsAuthenticated(false)
      toast.info('Your session expired. Sign in again to continue.')
    })
    const token = getAccessToken()
    const expiration = getTokenExpiration(token)
    const checkExpiration = () => {
      const currentToken = getAccessToken()
      if (!currentToken || getTokenExpiration(currentToken) > Date.now()) return
      expireSession(currentToken)
    }
    const checkVisibility = () => {
      if (document.visibilityState === 'visible') checkExpiration()
    }
    // Background tabs can delay timers. Check before an action reaches a workspace handler.
    const guardInteraction = (event) => {
      const currentToken = getAccessToken()
      if (currentToken && getTokenExpiration(currentToken) > Date.now()) return
      event.preventDefault()
      event.stopPropagation()
      if (currentToken) expireSession(currentToken)
      else setIsAuthenticated(false)
    }
    let timer
    const scheduleExpiration = () => {
      const remaining = expiration - Date.now()
      if (remaining <= 0) expireSession(token)
      else timer = setTimeout(scheduleExpiration, Math.min(remaining, 2_147_483_647))
    }
    window.addEventListener('click', guardInteraction, true)
    window.addEventListener('submit', guardInteraction, true)
    window.addEventListener('focus', checkExpiration)
    window.addEventListener('pageshow', checkExpiration)
    document.addEventListener('visibilitychange', checkVisibility)
    if (token && Number.isFinite(expiration)) scheduleExpiration()
    return () => {
      unsubscribe()
      clearTimeout(timer)
      window.removeEventListener('click', guardInteraction, true)
      window.removeEventListener('submit', guardInteraction, true)
      window.removeEventListener('focus', checkExpiration)
      window.removeEventListener('pageshow', checkExpiration)
      document.removeEventListener('visibilitychange', checkVisibility)
    }
  }, [isAuthenticated, toast])

  const handleLogout = async () => {
    const accessToken = getAccessToken()
    try {
      if (accessToken) await authApi.logout(accessToken)
    } catch (error) {
      console.error('Logout API failed:', error.message)
    } finally {
      clearSession()
      setIsAuthenticated(false)
    }
  }

  if (!isAuthenticated) return <AuthPage onAuthenticated={() => setIsAuthenticated(true)} />
  return <AdminLayout onLogout={handleLogout} />
}

export default App
