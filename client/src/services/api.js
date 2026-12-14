const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const ACCESS_KEY = 'df_access';
const REFRESH_KEY = 'df_refresh';

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens({ accessToken, refreshToken }) {
  if (accessToken) localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function rawRequest(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { res, data };
}

export async function refresh() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  try {
    const { res, data } = await rawRequest('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    });
    if (!res.ok) {
      clearTokens();
      return false;
    }
    setTokens(data);
    return true;
  } catch {
    clearTokens();
    return false;
  }
}

export async function request(path, options = {}) {
  let token = getAccessToken();
  let { res, data } = await rawRequest(path, { ...options, token });

  if (res.status === 401) {
    const refreshed = await refresh();
    if (refreshed) {
      token = getAccessToken();
      ({ res, data } = await rawRequest(path, { ...options, token }));
    }
  }

  if (!res.ok) {
    const message = (data && data.error) || `Error ${res.status}`;
    throw new Error(message);
  }

  return data;
}

export const authApi = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),
  register: (nombre, email, password) =>
    request('/auth/register', { method: 'POST', body: { nombre, email, password } }),
  me: () => request('/auth/me'),
};

export const dashboardApi = {
  summary: () => request('/dashboard'),
};

export const portafoliosApi = {
  list: () => request('/portafolios'),
  create: (payload) => request('/portafolios', { method: 'POST', body: payload }),
};
