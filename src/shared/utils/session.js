const USER_KEY = 'user_data'
const SESSION_EXPIRED_EVENT = 'overt-voice:session-expired'

export const getAccessToken = () => sessionStorage.getItem('access_token') || localStorage.getItem('access_token')

export function getTokenExpiration(token) {
  const parts = token?.split('.') || []
  if (parts.length !== 3) return Infinity
  try {
    const claims = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    return Number.isFinite(claims.exp) ? claims.exp * 1000 : 0
  } catch {
    return 0
  }
}

export function clearSession() {
  for (const storage of [sessionStorage, localStorage]) {
    for (const key of ['access_token', 'user_role', USER_KEY]) storage.removeItem(key)
  }
}

export function expireSession(token) {
  if (!token || getAccessToken() !== token) return
  clearSession()
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
}

export function subscribeToSessionExpiry(listener) {
  window.addEventListener(SESSION_EXPIRED_EVENT, listener)
  return () => window.removeEventListener(SESSION_EXPIRED_EVENT, listener)
}

const tokenStorage = () => (localStorage.getItem('access_token') ? localStorage : sessionStorage)

/** Finds the user object in a login response ({ data: { user } } or { user }). */
export function extractUser(loginData) {
  const candidates = [loginData?.data?.user, loginData?.user, loginData?.data]
  return candidates.find((value) => value && typeof value === 'object' && (value.user_id ?? value.user_name)) || null
}

/** Keeps the signed-in user in the same storage as the access token (session or "remember me"). */
export function saveUser(user) {
  if (!user) return
  try {
    const target = tokenStorage()
    target.setItem(USER_KEY, JSON.stringify(user))
    ;(target === localStorage ? sessionStorage : localStorage).removeItem(USER_KEY)
  } catch { /* storage unavailable */ }
}

export function getUser() {
  try {
    const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearUser() {
  try {
    localStorage.removeItem(USER_KEY)
    sessionStorage.removeItem(USER_KEY)
  } catch { /* storage unavailable */ }
}

/** Signed-in user id: stored user first, then the access-token claims (for sessions started before user data was stored). */
export function currentUserId() {
  const stored = Number(getUser()?.user_id)
  if (Number.isInteger(stored) && stored > 0) return stored
  try {
    const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token') || ''
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(decodeURIComponent(escape(atob(payload))))
    const id = Number(claims.user_id ?? claims.sub)
    return Number.isInteger(id) && id > 0 ? id : null
  } catch {
    return null
  }
}

export const userInitial = (user) => String(user?.user_name || user?.email || 'U').trim().charAt(0).toUpperCase() || 'U'

/** Signed-in user's email: stored user first, then the access-token claims. */
export function currentUserEmail() {
  const stored = String(getUser()?.email || '').trim()
  if (stored) return stored
  try {
    const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token') || ''
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return String(JSON.parse(decodeURIComponent(escape(atob(payload)))).email || '').trim()
  } catch {
    return ''
  }
}
