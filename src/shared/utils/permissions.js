const ROLE_KEY = 'user_role'
const ADMIN_ROLE_ID = 1
const ADMIN_ONLY_PAGES = ['users', 'users-status', 'batch-details', 'assign-leads', 'audit-logs', 'property-projects']

const tokenStorage = () => (localStorage.getItem('access_token') ? localStorage : sessionStorage)

const asRoleName = (value) => {
  if (!value) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return asRoleName(value[0])
  return asRoleName(value.role_name ?? value.name ?? value.role ?? value.lookup_name ?? value.display_value)
}

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(decodeURIComponent(escape(atob(payload))))
  } catch {
    return null
  }
}

/** Finds the role name in the login response, falling back to the JWT claims. */
export function extractRole(loginData, accessToken) {
  const sources = [loginData, loginData?.data, loginData?.user, loginData?.data?.user, decodeJwt(accessToken || '')]
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue
    const role = asRoleName(source.role_name ?? source.role ?? source.user_role ?? source.roles ?? source.user_type)
    if (role) return role
    const roleId = source.role_id ?? source.role?.role_id
    if (roleId !== undefined && roleId !== null && roleId !== '') return `role_id:${roleId}`
  }
  return ''
}

export function saveRole(role) {
  try {
    tokenStorage().setItem(ROLE_KEY, role || '')
    ;(tokenStorage() === localStorage ? sessionStorage : localStorage).removeItem(ROLE_KEY)
  } catch { /* storage unavailable */ }
}

export function clearRole() {
  try {
    localStorage.removeItem(ROLE_KEY)
    sessionStorage.removeItem(ROLE_KEY)
  } catch { /* storage unavailable */ }
}

export function getRole() {
  try {
    return localStorage.getItem(ROLE_KEY) || sessionStorage.getItem(ROLE_KEY) || ''
  } catch {
    return ''
  }
}

export const isAdminRole = (role = getRole()) => /admin/i.test(role) || role === `role_id:${ADMIN_ROLE_ID}`

/** Whether the current user may open a page. Unknown/other roles are treated as non-admin. */
export function canAccessPage(page, role = getRole()) {
  return !ADMIN_ONLY_PAGES.includes(page) || isAdminRole(role)
}
