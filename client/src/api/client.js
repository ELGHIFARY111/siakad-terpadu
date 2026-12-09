import axios from 'axios';

export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('sisri_auth_token');
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return config;
});

function toFormData(input, fileField = 'file') {
  if (input instanceof FormData) {
    return input;
  }
  const formData = new FormData();
  if (input instanceof File) {
    formData.append(fileField, input);
    return formData;
  }
  if (input && typeof input === 'object') {
    Object.entries(input).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, value);
      }
    });
  }
  return formData;
}

export function extractApiError(error, fallback = 'Terjadi kesalahan saat memproses permintaan.') {
  return (
    error?.response?.data?.error ||
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

export const authApi = {
  getActors: () => apiClient.get('/auth/actors').then((res) => res.data),
  register: (credentials) => apiClient.post('/auth/register', credentials).then((res) => res.data),
  login: (username, password, role) =>
    apiClient.post('/auth/login', { username, password, role }).then((res) => res.data),
  quickSwitch: (role, userId) =>
    apiClient
      .post('/auth/quick-switch', userId ? { role, userId } : { role })
      .then((res) => res.data),
};

export const skripsiApi = {
  list: () => apiClient.get('/skripsi').then((res) => res.data),
  getById: (id) => apiClient.get(`/skripsi/${id}`).then((res) => res.data),
  initiate: (id, payload) => {
    const body =
      payload instanceof FormData || payload?.file instanceof File
        ? toFormData(payload)
        : payload;
    return apiClient.post(`/skripsi/${id}/initiate`, body).then((res) => res.data);
  },
  approveMbkm: (id, actorName) =>
    apiClient
      .post(`/skripsi/${id}/mbkm-approve`, actorName ? { actorName } : {})
      .then((res) => res.data),
  validateApi: (id) => apiClient.post(`/skripsi/${id}/validate-api`).then((res) => res.data),
  submitFormTerpadu: (id, payload) =>
    apiClient.post(`/skripsi/${id}/form-terpadu`, payload).then((res) => res.data),
  approveForm: (id, payload) =>
    apiClient.post(`/skripsi/${id}/form-approve`, payload).then((res) => res.data),
  uploadFinalDoc: (id, fileOrPayload) =>
    apiClient
      .post(`/skripsi/${id}/final-doc`, toFormData(fileOrPayload))
      .then((res) => res.data),
  ratifyGrade: (id, payload) =>
    apiClient.post(`/skripsi/${id}/grade-ratify`, payload).then((res) => res.data),
};

export const bimbinganApi = {
  uploadDraft: (caseId, payload) =>
    apiClient
      .post(`/bimbingan/${caseId}/draft`, toFormData(payload))
      .then((res) => res.data),
  addLog: (caseId, payload) =>
    apiClient.post(`/bimbingan/${caseId}/log`, payload).then((res) => res.data),
  validate: (caseId, payload) =>
    apiClient.post(`/bimbingan/${caseId}/validate`, payload).then((res) => res.data),
};

export const ujianApi = {
  evaluate: (caseId, jenis, payload) =>
    apiClient.post(`/ujian/${caseId}/${jenis.toLowerCase()}/evaluation`, payload).then((res) => res.data),
  registerSempro: (caseId, fileOrPayload) =>
    apiClient
      .post(`/ujian/${caseId}/sempro/register`, toFormData(fileOrPayload))
      .then((res) => res.data),
  accSempro: (caseId, payload) =>
    apiClient.post(`/ujian/${caseId}/sempro/acc`, payload).then((res) => res.data),
  scheduleBatch: (payload = {}) =>
    apiClient.post('/ujian/schedule-batch', payload).then((res) => res.data),
  submitSemproResult: (caseId, payload) =>
    apiClient.post(`/ujian/${caseId}/sempro/result`, payload).then((res) => res.data),
  uploadSemproRevisi: (caseId, fileOrPayload) =>
    apiClient
      .post(`/ujian/${caseId}/sempro/revisi`, toFormData(fileOrPayload))
      .then((res) => res.data),
  validateSemproRevisi: (caseId, payload) =>
    apiClient
      .post(`/ujian/${caseId}/sempro/validate-revisi`, payload)
      .then((res) => res.data),
  registerSidang: (caseId, fileOrPayload) =>
    apiClient
      .post(`/ujian/${caseId}/sidang/register`, toFormData(fileOrPayload))
      .then((res) => res.data),
  submitSidangResult: (caseId, payload) =>
    apiClient.post(`/ujian/${caseId}/sidang/result`, payload).then((res) => res.data),
  uploadSidangRevisi: (caseId, fileOrPayload) =>
    apiClient
      .post(`/ujian/${caseId}/sidang/revisi`, toFormData(fileOrPayload))
      .then((res) => res.data),
  validateSidangRevisi: (caseId, payload) =>
    apiClient
      .post(`/ujian/${caseId}/sidang/validate-revisi`, payload)
      .then((res) => res.data),
};

export const externalApi = {
  getStatus: (mahasiswaId) =>
    apiClient.get(`/external/status/${mahasiswaId}`).then((res) => res.data),
  updateSimulator: (mahasiswaId, payload) =>
    apiClient.patch(`/external/simulator/${mahasiswaId}`, payload).then((res) => res.data),
  resetDemo: () => apiClient.post('/external/reset-demo').then((res) => res.data),
  getAuditLogs: () => apiClient.get('/external/audit-logs').then((res) => res.data),
  getSchedules: () => apiClient.get('/external/schedules').then((res) => res.data),
};

export default apiClient;
