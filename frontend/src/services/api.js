
const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || '/api'
).replace(/\/+$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await res.text();

  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const msg = data?.error || data?.message || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data;
}

export const api = {
  getDashboard: () => request('/dashboard'),

  getLatestReading: () => request('/readings/latest'),

  getReadingHistory: (limit = 40, mode = '') =>
    request(`/readings/history?limit=${limit}${mode ? `&mode=${mode}` : ''}`),

  getAdvisor: () => request('/advisor'),

  getWeather: () => request('/weather'),

  getIrrigationHistory: (params = {}) => {
    const qs = new URLSearchParams();

    if (params.start_date) qs.set('start_date', params.start_date);
    if (params.end_date) qs.set('end_date', params.end_date);
    if (params.mode) qs.set('mode', params.mode);

    const query = qs.toString();

    return request(`/history${query ? `?${query}` : ''}`);
  },

  getHistoryCsvUrl: (params = {}) => {
    const qs = new URLSearchParams();

    if (params.start_date) qs.set('start_date', params.start_date);
    if (params.end_date) qs.set('end_date', params.end_date);
    if (params.mode) qs.set('mode', params.mode);

    const query = qs.toString();

    return `${API_BASE}/history/export${query ? `?${query}` : ''}`;
  },

  getAlerts: (unreadOnly = false) =>
    request(`/alerts${unreadOnly ? '?unread=true' : ''}`),

  acknowledgeAlert: (id) =>
    request('/alerts/acknowledge', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  acknowledgeAllAlerts: () =>
    request('/alerts/acknowledge', {
      method: 'POST',
      body: JSON.stringify({ all: true }),
    }),

  getDevice: () => request('/device'),

  reconnectDevice: () =>
    request('/device/reconnect', { method: 'POST' }),

  getSettings: () => request('/settings'),

  updateSettings: (payload) =>
    request('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  setMode: (mode) =>
    request('/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  controlPump: (command, emergency = false) =>
    request('/pump-control', {
      method: 'POST',
      body: JSON.stringify({
        device_id: 'AGROSAGE_ESP32_01',
        command,
        emergency,
      }),
    }),

  getPumpCommandStatus: (commandId) =>
    request(`/pump-control/${commandId}`),
};
