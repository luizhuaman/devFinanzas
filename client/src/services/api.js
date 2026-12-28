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
  summary: ({ periodo, moneda } = {}) => {
    const params = new URLSearchParams();
    if (periodo) params.set('periodo', periodo);
    if (moneda) params.set('moneda', moneda);
    const qs = params.toString();
    return request(`/dashboard${qs ? `?${qs}` : ''}`);
  },
};

export const portafoliosApi = {
  list: () => request('/portafolios'),
  create: (payload) => request('/portafolios', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/portafolios/${id}`, { method: 'PATCH', body: payload }),
  remove: (id) => request(`/portafolios/${id}`, { method: 'DELETE' }),
  detail: (id) => request(`/portafolios/${id}`),
  addTransaccion: (id, payload) =>
    request(`/portafolios/${id}/transacciones`, { method: 'POST', body: payload }),
  addEfectivo: (id, payload) =>
    request(`/portafolios/${id}/efectivo`, { method: 'POST', body: payload }),
  addDividendo: (id, payload) =>
    request(`/portafolios/${id}/dividendos`, { method: 'POST', body: payload }),
};

export const plantillasApi = {
  list: () => request('/plantillas'),
  create: (payload) => request('/plantillas', { method: 'POST', body: payload }),
};

export const activosApi = {
  list: () => request('/activos'),
  create: (payload) => request('/activos', { method: 'POST', body: payload }),
};

export const noticiasApi = {
  list: ({ q, categoria, misActivos } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (categoria && categoria !== 'Todos') params.set('categoria', categoria);
    if (misActivos) params.set('misActivos', 'true');
    const qs = params.toString();
    return request(`/noticias${qs ? `?${qs}` : ''}`);
  },
};

export const eventosApi = {
  list: ({ mes, tipo, misActivos } = {}) => {
    const params = new URLSearchParams();
    if (mes) params.set('mes', mes);
    if (tipo && tipo !== 'todos') params.set('tipo', tipo);
    if (misActivos) params.set('misActivos', 'true');
    const qs = params.toString();
    return request(`/eventos${qs ? `?${qs}` : ''}`);
  },
};

export const mercadoApi = {
  list: (mercado) => request(`/mercado?mercado=${encodeURIComponent(mercado)}`),
  addSimbolo: (payload) => request('/mercado/simbolos', { method: 'POST', body: payload }),
  addFavorito: (simboloId) =>
    request('/mercado/favoritos', { method: 'POST', body: { simbolo_id: simboloId } }),
  removeFavorito: (simboloId) =>
    request(`/mercado/favoritos/${encodeURIComponent(simboloId)}`, { method: 'DELETE' }),
};

export const valoracionApi = {
  resumen: (mercado) => request(`/valoracion?mercado=${encodeURIComponent(mercado)}`),
  detalle: (mercado, simbolo) =>
    request(`/valoracion/${encodeURIComponent(mercado)}/${encodeURIComponent(simbolo)}`),
  guardarSupuestos: (mercado, simbolo, overrides) =>
    request(
      `/valoracion/${encodeURIComponent(mercado)}/${encodeURIComponent(simbolo)}/supuestos`,
      { method: 'PUT', body: { overrides } }
    ),
  restaurarSupuestos: (mercado, simbolo) =>
    request(
      `/valoracion/${encodeURIComponent(mercado)}/${encodeURIComponent(simbolo)}/supuestos`,
      { method: 'DELETE' }
    ),
};
