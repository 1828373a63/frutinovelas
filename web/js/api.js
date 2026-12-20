const KEY = 'fn_token';
let token = localStorage.getItem(KEY) || '';

export const session = { user: null, meta: null };

export function setToken(t) {
  token = t || '';
  if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY);
}
export const hasToken = () => !!token;

export class ApiError extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data || {}; }
}

export async function api(path, { method = 'GET', body } = {}) {
  let resp;
  try {
    resp = await fetch(`${window.FN_API_BASE || ''}/api${path}`, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Sin conexión con el servidor. Revisa tu internet.');
  }
  let data = {};
  try { data = await resp.json(); } catch { /* sin cuerpo */ }
  if (resp.status === 401 && token && path !== '/auth/login') { setToken(''); session.user = null; }
  if (!resp.ok) throw new ApiError(resp.status, data.error || 'Algo salió mal.', data);
  return data;
}

export async function loadMe() {
  if (!token) { session.user = null; return null; }
  try { session.user = (await api('/me')).user; } catch { session.user = null; }
  return session.user;
}
export async function loadMeta() {
  session.meta = await api('/meta');
  return session.meta;
}
export const catName = (k) => session.meta?.categories.find((c) => c.key === k) || { name: k, emoji: '🍓' };
