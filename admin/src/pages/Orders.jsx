import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { orders as ordersApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { printComanda } from '../utils/comandaHtml';
import { formatOrderItemName } from '../utils/orderItemDisplay';

const CLIENT_URL = (import.meta.env.VITE_CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Aguardando' },
  { value: 'confirmed', label: 'Confirmado' },
  { value: 'preparing', label: 'Em preparo' },
  { value: 'ready', label: 'Pronto p/ entrega' },
  { value: 'out_for_delivery', label: 'Saiu p/ entrega' },
  { value: 'served', label: 'Servido (mesa)' },
  { value: 'delivered', label: 'Entregue' },
  { value: 'cancelled', label: 'Cancelado' },
];

const STATUS_NOVOS = ['pending', 'confirmed'];
const STATUS_EM_PROCESSO = ['preparing', 'out_for_delivery']; // "ready" só aparece em Entregas
const STATUS_OUTROS = ['ready', 'delivered', 'cancelled']; // Cozinha/Entregas/Entregues/Cancelados
const STATUS_FINALIZADOS = ['delivered', 'cancelled'];

function partitionOrders(list, includeOutros = false) {
  const novos = list.filter((o) => STATUS_NOVOS.includes(o.status));
  const emProcesso = list.filter((o) => STATUS_EM_PROCESSO.includes(o.status));
  const outros = includeOutros ? list.filter((o) => STATUS_OUTROS.includes(o.status)) : [];
  return { novos, emProcesso, outros };
}

function filterOrdersBySearch(list, search) {
  const q = search.trim().replace(/^#/, '').toLowerCase();
  if (!q) return list;
  return list.filter((o) => {
    const code = (o.id || '').slice(0, 8).toLowerCase();
    const fullId = (o.id || '').toLowerCase();
    const name = (o.customerName || '').toLowerCase();
    const tableName = (o.table?.name || '').toLowerCase();
    const phone = (o.customerPhone || '').replace(/\D/g, '');
    const qNum = q.replace(/\D/g, '');
    return (
      code.includes(q) ||
      fullId.includes(q) ||
      name.includes(q) ||
      tableName.includes(q) ||
      (qNum.length >= 2 && phone.includes(qNum))
    );
  });
}

export default function Orders() {
  const { user } = useAuth();
  const { notify, orderEventVersion } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const isMesas = location.pathname.startsWith('/mesas/');
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openOrderId, setOpenOrderId] = useState(null);
  const [searchFilter, setSearchFilter] = useState('');
  const fetchOrders = () => {
    ordersApi.list().then(setList).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    if (orderEventVersion > 0) fetchOrders();
  }, [orderEventVersion]);

  useEffect(() => {
    const id = location.state?.openOrderId;
    if (id) {
      setOpenOrderId(id);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state?.openOrderId, location.pathname, navigate]);

  useEffect(() => {
    if (!openOrderId || list.length === 0) return;
    const id = openOrderId;
    setOpenOrderId(null);
    const el = document.getElementById(`order-${id}`);
    if (el) {
      setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        el.classList.add('order-card--highlight');
        setTimeout(() => el.classList.remove('order-card--highlight'), 2500);
      }, 300);
    }
  }, [openOrderId, list]);

  useEffect(() => {
    const poll = setInterval(fetchOrders, 25000);
    return () => clearInterval(poll);
  }, []);

  const handleStatus = async (orderId, status) => {
    try {
      await ordersApi.updateStatus(orderId, status);
      setList((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      notify('Status atualizado', 'success', { addToFeed: false });
    } catch (e) {
      setError(e.message);
      notify(e.message, 'error');
    }
  };

  const handlePrint = async (order) => {
    try {
      await printComanda(order);
      notify('Comanda enviada para impressão', 'success');
    } catch (e) {
      setError(e.message);
      notify(e.message || 'Erro ao imprimir', 'error');
    }
  };

  const canChangeStatus = ['admin', 'attendant'].includes(user?.role);

  const filteredList = filterOrdersBySearch(list, searchFilter);
  const hasSearch = searchFilter.trim().length > 0;

  const deliveryList = filteredList.filter((o) => !o.tableId);
  const tableList = filteredList.filter((o) => o.tableId);
  const displayList = isMesas ? tableList : deliveryList;
  const partition = partitionOrders(displayList, hasSearch);

  function renderOrderCard(order, isTableOrder = false) {
    return (
      <div key={order.id} id={`order-${order.id}`} className={`card order-card ${isTableOrder ? 'order-card--mesa' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            {isTableOrder && <span className="order-card__mesa-badge">Mesa</span>}
            <span className={`status-badge status-${order.status.replace(/-/g, '_')}`}>{STATUS_OPTIONS.find((s) => s.value === order.status)?.label || order.status}</span>
            <span style={{ marginLeft: '0.5rem', color: 'var(--muted)' }}>#{order.id.slice(0, 8)}</span>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.9rem' }}>
              {isTableOrder ? (order.table?.name || order.customerName || 'Mesa') : (order.customerName || order.customerPhone)}
              {!isTableOrder && order.customerPhone && ` · ${order.customerPhone}`}
            </p>
            {isTableOrder ? (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>Consumo no local</p>
            ) : (
              <>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>
                  {order.address}{order.complement ? ` - ${order.complement}` : ''}
                  {order.neighborhood || order.balneario ? ` — ${order.neighborhood || order.balneario}` : ''}
                  {order.city ? ` — ${order.city}` : ''}
                </p>
                {order.latitude != null && order.longitude != null && (
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
                    Localização GPS (capturada no pedido): {Number(order.latitude).toFixed(6)}, {Number(order.longitude).toFixed(6)}
                    {' · '}
                    <a href={`https://www.google.com/maps?q=${order.latitude},${order.longitude}`} target="_blank" rel="noopener noreferrer">Ver no mapa</a>
                  </p>
                )}
              </>
            )}
            <p style={{ margin: '0.25rem 0 0', fontWeight: 600 }}>R$ {order.total.toFixed(2)}</p>
            {!isTableOrder && order.deliveryUser && (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--accent)' }}>
                Entregador: {order.deliveryUser.name || order.deliveryUser.phone}
              </p>
            )}
            {!isTableOrder && order.deliveryToken && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: '0.5rem' }}
                onClick={() => {
                  const link = `${CLIENT_URL}/entrega?order=${order.id}&token=${order.deliveryToken}`;
                  navigator.clipboard.writeText(link).then(
                    () => notify('Link copiado! Envie ao entregador (WhatsApp, etc.).', 'success', { addToFeed: false }),
                    () => notify('Não foi possível copiar.', 'error')
                  );
                }}
              >
                📱 Copiar link para entregador
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline" onClick={() => handlePrint(order)}>
              Imprimir comanda
            </button>
            {canChangeStatus && (
              <>
                {order.status === 'pending' && (
                  <button type="button" className="btn" onClick={() => handleStatus(order.id, 'confirmed')}>
                    Confirmar
                  </button>
                )}
                {STATUS_NOVOS.includes(order.status) && (
                  <button type="button" className="btn" onClick={() => handleStatus(order.id, 'preparing')}>
                    Enviar p/ cozinha
                  </button>
                )}
                {!STATUS_FINALIZADOS.includes(order.status) && (
                  <select
                    className="input"
                    style={{ width: 'auto', margin: 0 }}
                    value={order.status}
                    onChange={(e) => handleStatus(order.id, e.target.value)}
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                )}
              </>
            )}
          </div>
        </div>
        <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--muted)' }}>
          {order.items?.map((i) => formatOrderItemName(i)).join(' · ')}
        </div>
      </div>
    );
  }

  const isTable = isMesas;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Pedidos — {isMesas ? 'Mesas' : 'Delivery'}</h1>
        <p className="page-desc">
          {isMesas
            ? 'Pedidos de mesa. Pronto p/ mesa e levando à mesa aparecem em Entregas (Mesas).'
            : 'Pedidos delivery. Pronto p/ entrega aparece em Entregas (Delivery), onde você define o entregador.'}
        </p>
        {!loading && (
          <div className="orders-filter">
            <input
              type="search"
              className="input orders-filter__input"
              placeholder={isMesas ? 'Buscar por código ou nome da mesa...' : 'Buscar por código ou nome do cliente...'}
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              aria-label="Filtrar pedidos"
            />
            {searchFilter.trim() && (
              <span className="orders-filter__hint">
                {displayList.length} de {list.length} pedido(s)
              </span>
            )}
          </div>
        )}
      </header>
      {error && <p style={{ color: 'var(--danger)', marginBottom: '0.5rem' }}>{error}</p>}
      {loading ? (
        <p className="loading-msg">Carregando...</p>
      ) : (
        <div className="orders-sections">
          <div className="orders-block">
            <section className="orders-section">
              <h3 className="orders-section__title">Novos</h3>
              <p className="orders-section__sub">Aguardando e confirmados</p>
              <div className="orders-section__list">
                {partition.novos.length === 0 ? <p className="orders-section__empty">Nenhum pedido novo</p> : partition.novos.map((o) => renderOrderCard(o, isTable))}
              </div>
            </section>
            <section className="orders-section">
              <h3 className="orders-section__title">Em processo</h3>
              <p className="orders-section__sub">{isMesas ? 'Em preparo' : 'Em preparo ou em rota (pronto p/ entrega fica em Entregas)'}</p>
              <div className="orders-section__list">
                {partition.emProcesso.length === 0 ? <p className="orders-section__empty">Nenhum pedido em processo</p> : partition.emProcesso.map((o) => renderOrderCard(o, isTable))}
              </div>
            </section>
            {hasSearch && partition.outros.length > 0 && (
              <section className="orders-section">
                <h3 className="orders-section__title">Outros status</h3>
                <p className="orders-section__sub">Resultado da busca</p>
                <div className="orders-section__list">
                  {partition.outros.map((o) => renderOrderCard(o, isTable))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
