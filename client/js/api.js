/**
 * Cookie session client. Sends the CSRF header, refreshes once on 401,
 * and throws ApiError with the server message.
 */

export class ApiError extends Error {
  constructor(status, payload) {
    super(payload?.error?.message || 'Request failed');
    this.status = status;
    this.code = payload?.error?.code || 'ERROR';
    this.payload = payload;
  }
}

function readCsrf() {
  const match = document.cookie.match(/(?:^|; )csrfToken=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export async function ensureCsrf() {
  if (!readCsrf()) {
    const response = await fetch('/api/v1/auth/csrf', { credentials: 'include' });
    if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  }
}

async function raw(path, options, retry) {
  await ensureCsrf();
  const headers = { ...(options.headers || {}) };
  const method = options.method || 'GET';
  if (options.json && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const token = readCsrf();
  if (token && method !== 'GET' && method !== 'HEAD') headers['X-CSRF-Token'] = token;
  const response = await fetch(`/api/v1${path}`, {
    method,
    credentials: 'include',
    headers,
    body: options.json ? JSON.stringify(options.json) : options.body,
  });
  if (response.status === 401 && !retry && !path.startsWith('/auth/')) {
    const refresh = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': readCsrf() },
    });
    if (refresh.ok) return raw(path, options, true);
  }
  return response;
}

export async function api(path, options = {}) {
  const response = await raw(path, options);
  const text = await response.text();
  let payload = {};
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = { error: { message: text } }; }
  }
  if (!response.ok) throw new ApiError(response.status, payload);
  return payload;
}

export function track(event, path = location.pathname) {
  api('/analytics', { method: 'POST', json: { event, path } }).catch(() => {});
}
