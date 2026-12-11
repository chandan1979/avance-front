import { expireSession, getAccessToken } from '../utils/session'

const USE_PROXY = import.meta.env.VITE_USE_PROXY === 'true'
const CONFIGURED_API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const API_PROXY_PATH = new URL(CONFIGURED_API_URL || '/avance/api/v1', window.location.origin).pathname
const API_BASE_URL = USE_PROXY || !CONFIGURED_API_URL ? API_PROXY_PATH : CONFIGURED_API_URL

const API_PATHS = {
  checkAdminUser: '/auth/check-admin-user',
  adminRegister: '/auth/admin-register',
  userRegister: '/auth/user-register',
  login: '/auth/login',
  forgotPassword: '/auth/forgot-password',
  resetPassword: '/auth/reset-password',
  logout: '/auth/logout',
  uploadCustomers: '/upload/upload-customers',
  saveErrorCustomer: '/customers/save-error-customer',
  listAllCustomers: '/customers/list-all-customers',
  listCallingBatches: '/calling-batches/list-calling-batch',
  updateCallingBatch: '/calling-batches/update-calling-batch',
  getCallingBatchById: '/calling-batches/get-calling-batch-by-id',
  listCallingBatchNames: '/calling-batches/list-calling-batch-names',
  getBatchRecordsByName: '/calling-batches/get-batch-records-by-name',
  reprocessErrorRecord: '/calling-batches/reprocess-error-record',
  deleteCallingBatch: '/calling-batches/delete-calling-batch',
  listCalls: '/calls/calls-list',
  callEvents: '/calls/events',
  searchLeads: '/leads/search-leads',
  listAllLeads: '/leads/list-all-leads',
  fetchLookupValues: '/lookups/fetch-values',
  listPropertyProjects: '/property-projects/list-property-projects',
  createPropertyProject: '/property-projects/create-property-project',
  getPropertyProjectById: '/property-projects/get-property-project-by-id',
  updatePropertyProject: '/property-projects/update-property-project',
  deactivatePropertyProject: '/property-projects/delete-property-project',
  listUsers: '/users/list-users',
  listActiveAgents: '/users/list-active-agents',
  getUserById: '/users/get-user-by-id',
  assignLeads: '/leads/assign-leads',
  unassignLeads: '/leads/unassign-leads',
  createUser: '/users/create-user',
  updateUser: '/users/update-user',
  getDashboardSummary: '/dashboard/get-dashboard-summary',
  sendSupportRequest: '/support/send-support-request',
  getAuditFilterOptions: '/audit-logs/get-audit-filter-options',
  listAuditLogs: '/audit-logs/list-audit-logs',
}

async function request(url, options = {}) {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE_URL}${url}`, {
    credentials: 'include',
    ...options,
    headers,
  })
  if (response.status === 401 && url !== API_PATHS.logout) {
    const authorization = headers.get('Authorization')
    if (authorization?.startsWith('Bearer ')) expireSession(authorization.slice(7))
  }
  if (response.headers.get('x-aes-encrypted') === '1') {
    throw new Error('This frontend requires the HTTPS API with payload encryption disabled.')
  }
  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json')
    ? (await response.json()) ?? {}
    : { message: await response.text() }

  if (!response.ok) {
    const validationItems = Array.isArray(data.detail)
      ? data.detail
      : Array.isArray(data.data)
        ? data.data
        : null
    const detail = validationItems
      ? validationItems.map((item) => item.msg).filter(Boolean).join(' ')
      : data.detail
    const connectionMessage = [502, 503, 504].includes(response.status)
      ? 'The authentication server is unavailable. Please start the backend and try again.'
      : ''

    const requestError = new Error(
      detail || data.message || data.error || connectionMessage || 'Something went wrong. Please try again.',
    )
    requestError.status = response.status
    requestError.data = data
    throw requestError
  }

  return data
}

export const authApi = {
  checkAdminUser(signal) {
    return request(API_PATHS.checkAdminUser, {
      method: 'POST',
      signal,
      body: JSON.stringify({}),
    })
  },

  registerAdmin({ name, email, password }) {
    return request(API_PATHS.adminRegister, {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    })
  },

  registerUser({ name, email, password }) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.userRegister, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ name, email, password }),
    })
  },

  login({ email, password }) {
    return request(API_PATHS.login, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },

  forgotPassword(email) {
    return request(API_PATHS.forgotPassword, {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  resetPassword({ email, otp, newPassword }) {
    return request(API_PATHS.resetPassword, {
      method: 'POST',
      body: JSON.stringify({
        email,
        otp,
        new_password: newPassword,
      }),
    })
  },

  logout(accessToken) {
    return request(API_PATHS.logout, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ access_token: accessToken }),
    })
  },
}

export const customersApi = {
  listAllCustomers({ search = '', limit = 100, page = 1, customers_added_this_month = false, followup_count = false } = {}, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')

    return request(API_PATHS.listAllCustomers, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ search, limit, page, customers_added_this_month, followup_count }),
    })
  },
}

export const uploadApi = {
  uploadCustomerFile(file, { property_project_id, page = 1, limit = 100 } = {}) {
    const formData = new FormData()
    formData.append('file', file)
    if (property_project_id) formData.append('property_project_id', String(property_project_id))
    formData.append('page', String(page))
    formData.append('limit', String(limit))
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')

    return request(API_PATHS.uploadCustomers, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: formData,
    })
  },

  saveErrorCustomer(customer) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')

    return request(API_PATHS.saveErrorCustomer, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify(customer),
    })
  },
}

export const batchApi = {
  listCallingBatches({ limit = 100, offset = 0, property_project_id } = {}, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')

    return request(API_PATHS.listCallingBatches, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ limit, offset, ...(property_project_id ? { property_project_id: Number(property_project_id) } : {}) }),
    })
  },

  updateCallingBatch(batch) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.updateCallingBatch, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify(batch),
    })
  },

  getCallingBatchById(batchId, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.getCallingBatchById, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ batch_id: batchId }),
    })
  },

  listCallingBatchNames(signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.listCallingBatchNames, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({}),
    })
  },

  getBatchRecordsByName(batchName, { page = 1, limit = 20 } = {}, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.getBatchRecordsByName, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ batch_name: batchName, page, limit }),
    })
  },

  reprocessErrorRecord(errorRecord) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.reprocessErrorRecord, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify(errorRecord),
    })
  },

  deleteCallingBatch(batchId) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.deleteCallingBatch, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ batch_id: Number(batchId) }),
    })
  },
}

export const callsApi = {
  getEventsUrl() {
    return `${API_BASE_URL}${API_PATHS.callEvents}`
  },

  getAccessToken,
  expireSession,

  listCalls({ limit = 100, offset = 0 } = {}, signal) {
    const accessToken = getAccessToken()

    return request(API_PATHS.listCalls, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ limit, offset }),
    })
  },
}

export const dashboardApi = {
  getSummary({ startDate, startTime = '00:00:00', endDate, endTime = '23:59:59' } = {}, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    const payload = {}
    const normalizeTime = (value, fallback) => {
      const time = value || fallback
      return /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : time
    }

    if (startDate) payload.start_date = new Date(`${startDate}T${normalizeTime(startTime, '00:00:00')}.000Z`).toISOString()
    if (endDate) payload.end_date = new Date(`${endDate}T${normalizeTime(endTime, '23:59:59')}.000Z`).toISOString()

    return request(API_PATHS.getDashboardSummary, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify(payload),
    })
  },
}

export const leadsApi = {
  listAllLeads({ search = '', limit = 100, page = 1, status_id } = {}, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')

    return request(API_PATHS.listAllLeads, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({
        search, limit, page,
        ...(status_id != null && status_id !== '' ? { status_id } : {}),
      }),
    })
  },

  assignLeads({ userId, leadIds }) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.assignLeads, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ user_id: Number(userId), lead_ids: leadIds.map(Number) }),
    })
  },

  unassignLeads({ leadIds }) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.unassignLeads, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ lead_ids: leadIds.map(Number) }),
    })
  },

  searchLeads({ search = '', limit = 100, page = 1, status_id, property_project_id }, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')

    return request(API_PATHS.searchLeads, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({
        search, limit, page,
        ...(status_id != null && status_id !== '' ? { status_id } : {}),
        ...(property_project_id ? { property_project_id: Number(property_project_id) } : {}),
      }),
    })
  },
}

function postPropertyProject(path, payload, signal) {
  const accessToken = getAccessToken()
  return request(path, {
    method: 'POST',
    signal,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    body: JSON.stringify(payload),
  })
}

export const propertyProjectApi = {
  list(filters = {}, signal) {
    return postPropertyProject(API_PATHS.listPropertyProjects, filters, signal)
  },
  create(fields) {
    return postPropertyProject(API_PATHS.createPropertyProject, fields)
  },
  getById(propertyProjectId, signal) {
    return postPropertyProject(API_PATHS.getPropertyProjectById, { property_project_id: propertyProjectId }, signal)
  },
  update(propertyProjectId, fields) {
    return postPropertyProject(API_PATHS.updatePropertyProject, { ...fields, property_project_id: propertyProjectId })
  },
  deactivate(propertyProjectId) {
    return postPropertyProject(API_PATHS.deactivatePropertyProject, { property_project_id: propertyProjectId })
  },
}

export const lookupApi = {
  fetchValues(lookupType, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.fetchLookupValues, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ lookup_type: lookupType }),
    })
  },
}

export const userApi = {
  getById(userId, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.getUserById, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ user_id: Number(userId) }),
    })
  },
  listActiveAgents(signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.listActiveAgents, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({}),
    })
  },
  listUsers({ limit = 100, offset = 0 } = {}, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.listUsers, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify({ limit, offset }),
    })
  },
  createUser(user) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.createUser, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify(user),
    })
  },
  updateUser(user) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    return request(API_PATHS.updateUser, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify(user),
    })
  },
}

export { API_BASE_URL, API_PATHS, API_PROXY_PATH, USE_PROXY }
export const supportApi = {
  /** Sends a support mail (multipart/form-data) with any number of attachments. */
  sendSupportRequest({ title, description, fromEmail, toEmail, attachments = [] }) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    const formData = new FormData()
    formData.append('title', title)
    formData.append('description', description)
    formData.append('from_email', fromEmail)
    formData.append('to_email', toEmail)
    attachments.forEach((file) => formData.append('attachments', file))
    return request(API_PATHS.sendSupportRequest, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: formData,
    })
  },
}

export const auditApi = {
  getFilterOptions(signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')

    return request(API_PATHS.getAuditFilterOptions, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    })
  },

  listLogs({ limit = 50, offset = 0, search, startDate, endDate, targetType, action } = {}, signal) {
    const accessToken = localStorage.getItem('access_token') || sessionStorage.getItem('access_token')
    const payload = { limit, offset }
    // Only send filters the admin actually chose (never placeholder values).
    if (search) payload.search = search
    if (startDate) payload.start_date = new Date(`${startDate}T00:00:00.000Z`).toISOString()
    if (endDate) payload.end_date = new Date(`${endDate}T23:59:59.000Z`).toISOString()
    if (targetType) payload.target_type = targetType
    if (action) payload.action = action

    return request(API_PATHS.listAuditLogs, {
      method: 'POST',
      signal,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: JSON.stringify(payload),
    })
  },
}
