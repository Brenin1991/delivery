const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const API = `${API_BASE}/api`;

/** URL completa para imagem do backend (ex: /uploads/xxx.jpg → http://localhost:4000/uploads/xxx.jpg) */
export function imageUrl(path) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${API_BASE}${path}`;
}

function getToken() {
  return localStorage.getItem('token');
}

export async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

export const auth = {
  identify: (phone) => api('/auth/identify', { method: 'POST', body: JSON.stringify({ phone }) }),
  registerCustomer: (phone, name) =>
    api('/auth/register-customer', { method: 'POST', body: JSON.stringify({ phone, name }) }),
  me: () => api('/auth/me'),
};

export const products = {
  list: () => api('/products'),
  /** Lista para combo escolha: inclui produtos exclusivos para combo */
  listForCombo: () => api('/products/for-combo', { cache: 'no-store' }),
  get: (id) => api(`/products/${id}`),
};

export const flavors = {
  list: () => api('/flavors'),
};

export const combos = {
  list: () => api('/combos'),
  get: (id) => api(`/combos/${id}`),
};

export const promotions = {
  list: () => api('/promotions'),
};

export const cities = {
  list: () => api('/cities', { cache: 'no-store' }),
};

export const balnearios = {
  /** Lista áreas de entrega; se passar cityId, filtra por cidade */
  list: (cityId) =>
    api(cityId ? `/balnearios?cityId=${encodeURIComponent(cityId)}` : '/balnearios', {
      cache: 'no-store',
    }),
  /** Frete por id da área (retorna freight, balneario, city) */
  freight: (zoneId) => api(`/balnearios/freight?zoneId=${encodeURIComponent(zoneId)}`),
};

export const orders = {
  create: (body) => api('/orders', { method: 'POST', body: JSON.stringify(body) }),
  track: (id) => api(`/orders/track/${id}`),
  my: () => api('/orders/my'),
  /** Link entregador: ver pedido por token (público) */
  deliveryView: (orderId, token) =>
    api(`/orders/delivery-view/${orderId}?token=${encodeURIComponent(token)}`),
  /** Link entregador: iniciar entrega (público) */
  startDelivery: (orderId, token) =>
    api(`/orders/delivery-view/${orderId}/start`, {
      method: 'PATCH',
      body: JSON.stringify({ token }),
    }),
  /** Link entregador: finalizar entrega (público) */
  completeDelivery: (orderId, token) =>
    api(`/orders/delivery-view/${orderId}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({ token }),
    }),
};
