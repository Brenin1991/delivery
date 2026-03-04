import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { orders as ordersApi, auth as authApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { formatOrderItemName } from '../utils/orderItemDisplay';

const CLIENT_URL = (import.meta.env.VITE_CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');

function mapLink(order) {
  if (order.latitude != null && order.longitude != null) {
    return `https://www.google.com/maps?q=${order.latitude},${order.longitude}`;
  }
  const parts = [order.address];
  if (order.complement) parts.push(order.complement);
  if (order.neighborhood) parts.push(order.neighborhood);
  if (order.balneario) parts.push(order.balneario);
  if (order.city) parts.push(order.city);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`;
}

export default function Delivery() {
  const { user } = useAuth();
  const { notify, orderEventVersion } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const isMesas = location.pathname.startsWith('/mesas/');
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assignOrderId, setAssignOrderId] = useState(null);
  const [deliveryUsers, setDeliveryUsers] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [openOrderId, setOpenOrderId] = useState(null);

  const fetchDelivery = () => {
    ordersApi
      .list()
      .then((data) => {
        const all = Array.isArray(data) ? data : [];
        const readyOrOut = all.filter((o) => ['ready', 'out_for_delivery'].includes(o.status));
        const byType = isMesas ? readyOrOut.filter((o) => o.tableId) : readyOrOut.filter((o) => !o.tableId);
        if (!isMesas && user?.role === 'delivery' && user?.id) {
          setList(byType.filter((o) => o.deliveryUserId === user.id));
        } else {
          setList(byType);
        }
      })
      .catch(() => setList([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDelivery();
  }, [isMesas]);

  useEffect(() => {
    if (orderEventVersion > 0) fetchDelivery();
  }, [orderEventVersion]);

  useEffect(() => {
    if (assignOrderId) {
      authApi.listStaff('delivery').then(setDeliveryUsers).catch(() => setDeliveryUsers([]));
    }
  }, [assignOrderId]);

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

  const handleStatus = async (orderId, status) => {
    try {
      await ordersApi.updateStatus(orderId, status);
      setList((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      const code = orderId?.slice(0, 8) || '';
      if (status === 'delivered') {
        notify(`Pedido #${code} marcado como entregue`, 'success', { orderId, orderStatus: 'delivered' });
      } else {
        notify('Status atualizado', 'success', { addToFeed: false });
      }
    } catch (e) {
      notify(e?.message || 'Erro ao atualizar', 'error');
    }
  };


  function renderCard(order, isTableOrder) {
    return (
      <div key={order.id} id={`order-${order.id}`} className={`card order-card ${isTableOrder ? 'order-card--mesa' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            {isTableOrder && <span className="order-card__mesa-badge">Mesa</span>}
            <strong>#{order.id.slice(0, 8)}</strong>
            <span className={`status-badge status-${order.status.replace(/-/g, '_')}`} style={{ marginLeft: '0.5rem' }}>
              {order.status === 'ready'
                ? (isTableOrder ? 'Pronto p/ mesa' : 'Pronto p/ entrega')
                : order.status === 'out_for_delivery'
                  ? (isTableOrder ? 'Levando à mesa' : 'Saiu p/ entrega')
                  : order.status}
            </span>
            <p style={{ margin: '0.5rem 0 0' }}>
              {isTableOrder ? (order.table?.name || order.customerName || 'Mesa') : (order.customerName || order.customerPhone)}
              {!isTableOrder && order.customerPhone && ` · ${order.customerPhone}`}
            </p>
            {isTableOrder ? (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem', color: 'var(--muted)' }}>Consumo no local</p>
            ) : (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem' }}>
                {order.address}{order.complement ? ` - ${order.complement}` : ''}
                {order.neighborhood || order.balneario ? ` — ${order.neighborhood || order.balneario}` : ''}
                {order.city ? ` — ${order.city}` : ''}
              </p>
            )}
            {!isTableOrder && order.latitude != null && order.longitude != null && (
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
                Localização GPS (capturada no pedido): {Number(order.latitude).toFixed(6)}, {Number(order.longitude).toFixed(6)}
              </p>
            )}
            <p style={{ margin: '0.25rem 0 0', fontWeight: 600 }}>R$ {order.total.toFixed(2)}</p>
            {!isTableOrder && order.deliveryUser && (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem', color: 'var(--accent)' }}>
                Entregador: {order.deliveryUser.name || order.deliveryUser.phone}
              </p>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
            {!isTableOrder && order.status === 'ready' && !order.deliveryUser && ['admin', 'attendant'].includes(user?.role) && (
              <button type="button" className="btn btn-primary" onClick={() => setAssignOrderId(order.id)}>
                Atribuir entregador
              </button>
            )}
            {!isTableOrder && order.deliveryToken && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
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
            {!isTableOrder && (
              <a href={mapLink(order)} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                Abrir no mapa
              </a>
            )}
            {!isTableOrder && order.status === 'out_for_delivery' && ['admin', 'attendant'].includes(user?.role) && (
              <button type="button" className="btn" onClick={() => handleStatus(order.id, 'delivered')}>
                Marcar entregue
              </button>
            )}
            {isTableOrder && order.status === 'ready' && ['admin', 'attendant', 'kitchen'].includes(user?.role) && (
              <button type="button" className="btn btn-primary" onClick={() => handleStatus(order.id, 'out_for_delivery')}>
                Pegar para levar à mesa
              </button>
            )}
            {isTableOrder && order.status === 'out_for_delivery' && ['admin', 'attendant', 'kitchen'].includes(user?.role) && (
              <button type="button" className="btn" onClick={() => handleStatus(order.id, 'served')}>
                Entregue na mesa
              </button>
            )}
          </div>
        </div>
        <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem', fontSize: '0.9rem' }}>
          {order.items?.map((i) => (
            <li key={i.id}>{formatOrderItemName(i)}</li>
          ))}
        </ul>
      </div>
    );
  }

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Entregas — {isMesas ? 'Mesas' : 'Delivery'}</h1>
        <p className="page-desc">
          {isMesas
            ? 'Pedidos prontos para o garçom. Pegue e marque &quot;Entregue na mesa&quot; ao servir.'
            : 'Pedidos prontos e em rota. Atribua o entregador e copie o link.' + (user?.role === 'delivery' ? ' Aguarde o atendimento atribuir um pedido a você.' : '')}
        </p>
      </header>
      <div className="orders-sections">
        <div className="orders-block">
          <div className="orders-section__list">
            {list.length === 0 ? (
              <p className="orders-section__empty">
                {isMesas ? 'Nenhum pedido de mesa pronto.' : 'Nenhum pedido para entrega.' + (user?.role === 'delivery' ? ' Aguarde o atendimento atribuir um pedido a você.' : '')}
              </p>
            ) : (
              list.map((o) => renderCard(o, isMesas))
            )}
          </div>
        </div>
      </div>

      {assignOrderId && !isMesas && ['admin', 'attendant'].includes(user?.role) && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10 }} onClick={() => setAssignOrderId(null)}>
          <div className="card" style={{ minWidth: 280 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: '0.75rem' }}>Atribuir entregador</h3>
            {deliveryUsers.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>Nenhum entregador cadastrado. Cadastre em Equipe.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {deliveryUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="btn btn-block"
                    disabled={assigning}
                    onClick={async () => {
                      setAssigning(true);
                      try {
                        await ordersApi.assignDelivery(assignOrderId, u.id);
                        setAssignOrderId(null);
                        fetchDelivery();
                        notify('Entregador atribuído. Copie o link e envie a ele.', 'success', { addToFeed: false });
                      } catch (e) {
                        notify(e?.message || 'Erro ao atribuir entregador', 'error');
                      } finally {
                        setAssigning(false);
                      }
                    }}
                  >
                    {u.name || u.phone}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="btn btn-outline btn-block" style={{ marginTop: '0.75rem' }} onClick={() => setAssignOrderId(null)}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
