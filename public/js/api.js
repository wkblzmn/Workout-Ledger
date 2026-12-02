let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorizedCallback = fn;
}

export async function apiRequest(url, options = {}) {
  const fetchOptions = {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  };

  if (fetchOptions.body && typeof fetchOptions.body !== 'string') {
    fetchOptions.body = JSON.stringify(fetchOptions.body);
  }

  const res = await fetch(url, fetchOptions);
  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (res.status === 401 && url !== '/api/auth') {
    onUnauthorizedCallback?.();
    const err = new Error(data.error || 'Session locked. Please unlock again.');
    err.status = 401;
    throw err;
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }

  return data;
}

export const api = {
  getAuthStatus: () => apiRequest('/api/auth'),
  unlock: (passcode) => apiRequest('/api/auth', { method: 'POST', body: { passcode } }),
  lock: () => apiRequest('/api/auth', { method: 'DELETE' }),
  getHealth: () => apiRequest('/api/health'),
  bootstrap: () => apiRequest('/api/bootstrap'),

  createSession: (payload) => apiRequest('/api/sessions', { method: 'POST', body: payload }),
  updateSession: (id, payload) => apiRequest(`/api/sessions/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  deleteSession: (id) => apiRequest(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createTemplate: (payload) => apiRequest('/api/templates', { method: 'POST', body: payload }),
  updateTemplate: (id, payload) => apiRequest(`/api/templates/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  deleteTemplate: (id) => apiRequest(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createCheckin: (payload) => apiRequest('/api/checkins', { method: 'POST', body: payload }),
  updateCheckin: (id, payload) => apiRequest(`/api/checkins/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload }),
  deleteCheckin: (id) => apiRequest(`/api/checkins/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  updateSettings: (payload) => apiRequest('/api/settings', { method: 'PATCH', body: payload })
};
