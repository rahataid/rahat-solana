import axios from 'axios'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
})

// Attach JWT on every request
apiClient.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('rahat_token')
    if (token) config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Auto-redirect to login on 401 only for auth/profile checks, not all requests
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      const url: string = err.config?.url || ''
      // Only force logout on profile/token validation calls, not regular API failures
      if (url.includes('/auth/profile')) {
        localStorage.removeItem('rahat_token')
        localStorage.removeItem('rahat_user')
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post('/auth/login', { email, password }),
  profile: () => apiClient.get('/auth/profile'),
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export const dashboardApi = {
  stats: () => apiClient.get('/projects/dashboard'),
}

// ─── Projects ─────────────────────────────────────────────────────────────────
export const projectsApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get('/projects', { params }),
  get: (id: string) => apiClient.get(`/projects/${id}`),
  create: (data: unknown) => apiClient.post('/projects', data),
  update: (id: string, data: unknown) => apiClient.patch(`/projects/${id}`, data),
  assignGroups: (id: string, groupIds: string[]) =>
    apiClient.post(`/projects/${id}/groups`, { groupIds }),
  getGroups: (id: string) => apiClient.get(`/projects/${id}/groups`),
  getBeneficiaries: (id: string, params?: Record<string, string>) =>
    apiClient.get(`/projects/${id}/beneficiaries`, { params }),
}

// ─── Beneficiaries ────────────────────────────────────────────────────────────
export const beneficiaryApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get('/beneficiaries', { params }),
  get: (id: string) => apiClient.get(`/beneficiaries/${id}`),
  create: (data: unknown) => apiClient.post('/beneficiaries', data),
  update: (id: string, data: unknown) => apiClient.patch(`/beneficiaries/${id}`, data),
  createWallet: (id: string) => apiClient.post(`/beneficiaries/${id}/create-wallet`),
  importExcel: (file: File, projectId?: string) => {
    const fd = new FormData()
    fd.append('file', file)
    if (projectId) fd.append('projectId', projectId)
    return apiClient.post('/beneficiaries/import', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  downloadTemplate: () =>
    apiClient.get('/beneficiaries/import/template', { responseType: 'blob' }),
  walkIn: (data: unknown) => apiClient.post('/beneficiaries/walk-in', data),
}

// ─── Groups ───────────────────────────────────────────────────────────────────
export const groupApi = {
  list: () => apiClient.get('/groups'),
  get: (id: string) => apiClient.get(`/groups/${id}`),
  create: (data: unknown) => apiClient.post('/groups', data),
  addBeneficiary: (groupId: string, beneficiaryId: string) =>
    apiClient.patch(`/groups/${groupId}/add-beneficiary`, { beneficiaryId }),
}

// ─── Phases ───────────────────────────────────────────────────────────────────
export const phaseApi = {
  listByProject: (projectId: string) => apiClient.get(`/phases/project/${projectId}`),
  advance: (id: string) => apiClient.post(`/phases/${id}/advance`),
  forceActivate: (id: string, reason: string) =>
    apiClient.post(`/phases/${id}/force-activate`, { reason }),
  create: (data: unknown) => apiClient.post('/phases', data),
  update: (id: string, data: unknown) => apiClient.patch(`/phases/${id}`, data),
}

// ─── Triggers ─────────────────────────────────────────────────────────────────
export const triggerApi = {
  listByProject: (projectId: string) => apiClient.get(`/triggers/project/${projectId}`),
  create: (data: unknown) => apiClient.post('/triggers', data),
  update: (id: string, data: unknown) => apiClient.patch(`/triggers/${id}`, data),
  fire: (id: string) => apiClient.post(`/triggers/${id}/fire`),
  dismiss: (id: string) => apiClient.post(`/triggers/${id}/dismiss`),
  confirm: (id: string) => apiClient.post(`/triggers/${id}/fire`),
}

// ─── InKind ───────────────────────────────────────────────────────────────────
export const inkindApi = {
  listByProject: (projectId: string) => apiClient.get(`/inkind/project/${projectId}`),
  get: (id: string) => apiClient.get(`/inkind/item/${id}`),
  create: (data: unknown) => apiClient.post('/inkind', data),
  update: (id: string, data: unknown) => apiClient.patch(`/inkind/${id}`, data),
  assignToGroups: (id: string, groupIds: string[]) =>
    apiClient.post(`/inkind/${id}/assign-groups`, { groupIds }),
  assignToIndividual: (id: string, beneficiaryId: string) =>
    apiClient.post(`/inkind/${id}/assign-beneficiary`, { beneficiaryId }),
  getAssignmentLog: (projectId: string) =>
    apiClient.get(`/inkind/project/${projectId}/assignment-log`),
}

// ─── Vendors ──────────────────────────────────────────────────────────────────
export const vendorApi = {
  list: () => apiClient.get('/vendors'),
  get: (id: string) => apiClient.get(`/vendors/${id}`),
  create: (data: unknown) => apiClient.post('/vendors', data),
  update: (id: string, data: unknown) => apiClient.patch(`/vendors/${id}`, data),
  assignToProjects: (id: string, projectIds: string[]) =>
    apiClient.post(`/vendors/${id}/assign-projects`, { projectIds }),
}

// ─── Sensors ──────────────────────────────────────────────────────────────────
export const sensorApi = {
  list: () => apiClient.get('/sensors'),
  get: (id: string) => apiClient.get(`/sensors/${id}`),
  getReadings: (id: string, metric: string, hours = 168) =>
    apiClient.get(`/sensors/${id}/readings`, { params: { metric, hours } }),
  getForecast: (id: string, metric: string) =>
    apiClient.get(`/sensors/${id}/forecast`, { params: { metric } }),
  getLatest: (id: string, metric: string) =>
    apiClient.get(`/sensors/${id}/latest`, { params: { metric } }),
}

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationApi = {
  list: (isRead?: boolean) =>
    apiClient.get('/notifications', { params: isRead !== undefined ? { isRead } : {} }),
  markRead: (id: string) => apiClient.patch(`/notifications/${id}/read`),
  markAllRead: () => apiClient.patch('/notifications/read-all'),
}

// ─── Logs ─────────────────────────────────────────────────────────────────────
export const logsApi = {
  audit: (params?: Record<string, string>) =>
    apiClient.get('/logs/audit', { params }),
  tokenTx: (params?: Record<string, string>) =>
    apiClient.get('/logs/token-transactions', { params }),
  redemptions: (params?: Record<string, string>) =>
    apiClient.get('/logs/redemptions', { params }),
}

// ─── Users ────────────────────────────────────────────────────────────────────
export const usersApi = {
  list: () => apiClient.get('/users'),
  get: (id: string) => apiClient.get(`/users/${id}`),
  create: (data: unknown) => apiClient.post('/users', data),
  update: (id: string, data: unknown) => apiClient.patch(`/users/${id}`, data),
}
