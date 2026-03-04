const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const API = `${API_BASE}/api`;

function getToken() {
  return localStorage.getItem('adminToken');
}

export async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  if (res.status === 204) return;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

/** Upload de imagem: envia file, retorna { url } (path relativo, ex: /uploads/xxx.jpg) */
export async function uploadImage(file) {
  const token = getToken();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API}/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data.url; // ex: /uploads/xxx.jpg - frontend deve usar API_BASE + url para exibir
}

export function imageUrl(path) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${API_BASE}${path}`;
}

export const auth = {
  login: (phone, password) =>
    api('/auth/login', { method: 'POST', body: JSON.stringify({ phone, password }) }),
  me: () => api('/auth/me'),
  listStaff: (role) => api(role ? `/auth/staff?role=${role}` : '/auth/staff'),
  createStaff: (data) => api('/auth/staff', { method: 'POST', body: JSON.stringify(data) }),
};

export const products = {
  list: () => api('/products'),
  listAdmin: () => api('/products/admin'),
  listForMesas: () => api('/products/for-mesas'),
  listForCombo: () => api('/products/for-combo'),
  get: (id) => api(`/products/${id}`),
  create: (data) => api('/products', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/products/${id}`, { method: 'DELETE' }),
};

export const combos = {
  list: () => api('/combos'),
  listAdmin: () => api('/combos/admin'),
  listForMesas: () => api('/combos/for-mesas'),
  get: (id) => api(`/combos/${id}`),
  create: (data) => api('/combos', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/combos/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/combos/${id}`, { method: 'DELETE' }),
};

export const promotions = {
  list: () => api('/promotions'),
  listAdmin: () => api('/promotions/admin'),
  create: (data) => api('/promotions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/promotions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/promotions/${id}`, { method: 'DELETE' }),
};

export const categories = {
  list: () => api('/categories'),
  create: (data) => api('/categories', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/categories/${id}`, { method: 'DELETE' }),
};

export const flavors = {
  list: () => api('/flavors'),
  create: (data) => api('/flavors', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/flavors/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/flavors/${id}`, { method: 'DELETE' }),
};

export const cities = {
  list: () => api('/cities'),
  create: (data) => api('/cities', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/cities/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/cities/${id}`, { method: 'DELETE' }),
};

export const balnearios = {
  list: (cityId) => api(cityId ? `/balnearios?cityId=${cityId}` : '/balnearios'),
  create: (data) => api('/balnearios', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/balnearios/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/balnearios/${id}`, { method: 'DELETE' }),
};

export const tables = {
  list: () => api('/tables'),
  create: (data) => api('/tables', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => api(`/tables/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => api(`/tables/${id}`, { method: 'DELETE' }),
};

export const orders = {
  list: (status) => api(status ? `/orders/admin?status=${status}` : '/orders/admin'),
  listKitchen: () => api('/orders/kitchen'),
  listDelivery: () => api('/orders/delivery'),
  get: (id) => api(`/orders/${id}`),
  getByTable: (tableId) => api(`/orders/by-table/${tableId}`).then((r) => (Array.isArray(r) ? r : [])).catch(() => []),
  createTableOrder: (data) => api('/orders', { method: 'POST', body: JSON.stringify(data) }),
  addTableItems: (orderId, items) =>
    api(`/orders/${orderId}/items`, { method: 'PATCH', body: JSON.stringify({ items }) }),
  closeTable: (orderId, data) => api(`/orders/${orderId}/close-table`, { method: 'POST', body: JSON.stringify(data || {}) }),
  closeTableAll: (tableId, data) => api('/orders/close-table-all', { method: 'POST', body: JSON.stringify({ tableId, ...data }) }),
  markComandaPrinted: (orderId) => api(`/orders/${orderId}/comanda-printed`, { method: 'PATCH' }),
  updateStatus: (id, status) => api(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  assignDelivery: (id, deliveryUserId) =>
    api(`/orders/${id}/assign-delivery`, { method: 'PATCH', body: JSON.stringify({ deliveryUserId }) }),
};

const reportQuery = (from, to) => {
  const p = new URLSearchParams();
  if (from) p.set('from', from);
  if (to) p.set('to', to);
  return p.toString();
};

export const reports = {
  summary: (from, to) => api(`/reports/summary?${reportQuery(from, to)}`),
  topItems: (from, to, limit) => api(`/reports/top-items?${reportQuery(from, to)}${limit ? `&limit=${limit}` : ''}`),
  byPeriod: (from, to, group) => api(`/reports/by-period?${reportQuery(from, to)}${group ? `&group=${group}` : ''}`),
  byPayment: (from, to) => api(`/reports/by-payment?${reportQuery(from, to)}`),
  byZone: (from, to) => api(`/reports/by-zone?${reportQuery(from, to)}`),
  byDeliveryUser: (from, to) => api(`/reports/by-delivery-user?${reportQuery(from, to)}`),
  costs: (from, to) => api(`/reports/costs?${reportQuery(from, to)}`),
  byTable: (from, to) => api(`/reports/by-table?${reportQuery(from, to)}`),
  tableHistory: (from, to) => api(`/reports/table-history?${reportQuery(from, to)}`),
};

export const settings = {
  reset: (password, reset) =>
    api('/settings/reset', { method: 'POST', body: JSON.stringify({ password, reset }) }),
};
