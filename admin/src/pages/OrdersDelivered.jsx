import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { orders as ordersApi } from '../api';
import { useNotifications } from '../context/NotificationContext';
import { printComanda } from '../utils/comandaHtml';
import { formatOrderItemName } from '../utils/orderItemDisplay';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const socketUrl = API_URL.replace(/\/api.*/, '');

export default function OrdersDelivered() {
  const { notify } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const isMesas = location.pathname.startsWith('/mesas/');
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openOrderId, setOpenOrderId] = useState(null);

  const fetchOrders = () => {
    ordersApi
      .list()
      .then((data) => setList((Array.isArray(data) ? data : []).filter((o) => o.status === 'delivered')))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('adminToken');
    const s = io(socketUrl, { auth: { token }, transports: ['websocket', 'polling'] });
    s.on('connect', () => s.emit('join:admin'));
    s.on('order:updated', () => fetchOrders());
    return () => s.disconnect();
  }, []);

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

  const handlePrint = async (order) => {
    try {
      await printComanda(order);
      notify('Comanda enviada para impressão', 'success');
    } catch (e) {
      notify(e?.message || 'Erro ao imprimir', 'error');
    }
  };

  const deliveryList = list.filter((o) => !o.tableId);
  const tableList = list.filter((o) => o.tableId);
  const displayList = isMesas ? tableList : deliveryList;

  function renderCard(order, isTableOrder) {
    return (
      <div key={order.id} id={`order-${order.id}`} className={`card order-card ${isTableOrder ? 'order-card--mesa' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            {isTableOrder && <span className="order-card__mesa-badge">Mesa</span>}
            <span className="status-badge status-delivered">Entregue</span>
            <span style={{ marginLeft: '0.5rem', color: 'var(--muted)' }}>#{order.id.slice(0, 8)}</span>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.9rem' }}>
              {isTableOrder ? (order.table?.name || order.customerName || 'Mesa') : (order.customerName || order.customerPhone)}
              {!isTableOrder && order.customerPhone && ` · ${order.customerPhone}`}
            </p>
            {isTableOrder ? (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>Consumo no local</p>
            ) : (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>
                {order.address}
                {order.complement ? ` - ${order.complement}` : ''}
                {order.neighborhood || order.balneario ? ` — ${order.neighborhood || order.balneario}` : ''}
                {order.city ? ` — ${order.city}` : ''}
              </p>
            )}
            <p style={{ margin: '0.25rem 0 0', fontWeight: 600 }}>R$ {order.total?.toFixed(2)}</p>
            {!isTableOrder && order.deliveryUser && (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--accent)' }}>
                Entregador: {order.deliveryUser.name || order.deliveryUser.phone}
              </p>
            )}
          </div>
          <div>
            <button type="button" className="btn btn-outline" onClick={() => handlePrint(order)}>
              Imprimir comanda
            </button>
          </div>
        </div>
        <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--muted)' }}>
          {order.items?.map((i) => formatOrderItemName(i)).join(' · ')}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Finalizados — {isMesas ? 'Mesas' : 'Delivery'}</h1>
        <p className="page-desc">Pedidos já entregues / contas fechadas.</p>
      </header>
      {error && <p style={{ color: 'var(--danger)', marginBottom: '0.5rem' }}>{error}</p>}
      {loading ? (
        <p className="loading-msg">Carregando...</p>
      ) : (
        <div className="orders-sections">
          <div className="orders-block">
            <div className="orders-section__list">
              {displayList.length === 0 ? <p className="orders-section__empty">Nenhum pedido finalizado</p> : displayList.map((o) => renderCard(o, isMesas))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
