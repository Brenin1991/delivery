import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { orders as ordersApi } from '../api';
import { useNotifications } from '../context/NotificationContext';
import { printComanda } from '../utils/comandaHtml';
import { formatOrderItemName } from '../utils/orderItemDisplay';

function flavorsLabel(flavors) {
  if (!flavors) return '';
  if (typeof flavors === 'string') {
    try {
      const arr = JSON.parse(flavors);
      return Array.isArray(arr) ? arr.join(', ') : flavors;
    } catch {
      return flavors;
    }
  }
  return Array.isArray(flavors) ? flavors.join(', ') : '';
}

export default function Kitchen() {
  const { notify, orderEventVersion } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const isMesas = location.pathname.startsWith('/mesas/');
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openOrderId, setOpenOrderId] = useState(null);

  const fetchKitchen = () => {
    ordersApi.listKitchen().then(setList).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchKitchen();
  }, []);

  useEffect(() => {
    if (orderEventVersion > 0) fetchKitchen();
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

  const handleReady = async (orderId) => {
    try {
      await ordersApi.updateStatus(orderId, 'ready');
      setList((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: 'ready' } : o)));
      notify(`Pedido #${String(orderId).slice(0, 8)} marcado como pronto para entrega`, 'success', { orderId, orderStatus: 'ready' });
    } catch (e) {
      notify(e?.message || 'Erro ao atualizar', 'error');
    }
  };

  const deliveryList = list.filter((o) => !o.tableId);
  const tableList = list.filter((o) => o.tableId);
  const displayList = isMesas ? tableList : deliveryList;

  function renderCard(order, isTableOrder) {
    return (
      <div key={order.id} id={`order-${order.id}`} className={`card order-card ${isTableOrder ? 'order-card--mesa' : ''}`} style={{ borderLeft: `4px solid var(--warning)` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div>
            {isTableOrder && <span className="order-card__mesa-badge">Mesa</span>}
            <strong>#{order.id.slice(0, 8)}</strong>
            <span className={`status-badge status-${order.status.replace(/-/g, '_')}`} style={{ marginLeft: '0.5rem' }}>
              {order.status === 'preparing' ? 'Em preparo' : 'Pronto'}
            </span>
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.9rem' }}>
              {isTableOrder ? (order.table?.name || order.customerName || 'Mesa') : (order.customerName || order.customerPhone)}
              {!isTableOrder && order.customerPhone && ` · ${order.customerPhone}`}
            </p>
            {isTableOrder ? (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>Consumo no local</p>
            ) : (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>
                {order.address}{order.complement ? ` - ${order.complement}` : ''}
                {order.neighborhood || order.balneario ? ` — ${order.neighborhood || order.balneario}` : ''}
                {order.city ? ` — ${order.city}` : ''}
                {order.notes ? ` | Obs: ${order.notes}` : ''}
              </p>
            )}
            {!isTableOrder && order.latitude != null && order.longitude != null && (
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
                Localização GPS: {Number(order.latitude).toFixed(6)}, {Number(order.longitude).toFixed(6)}
                {' · '}
                <a href={`https://www.google.com/maps?q=${order.latitude},${order.longitude}`} target="_blank" rel="noopener noreferrer">Ver no mapa</a>
              </p>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline" onClick={async () => {
              try {
                await printComanda(order);
                notify('Comanda enviada para impressão', 'success');
              } catch (e) {
                notify(e?.message || 'Erro ao imprimir', 'error');
              }
            }}>
              Imprimir comanda
            </button>
            {order.status === 'preparing' && (
              isTableOrder ? (
                <button type="button" className="btn" onClick={() => handleReady(order.id)}>
                  Pronto p/ mesa
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => handleReady(order.id)}>
                  Pronto p/ entrega (UC24)
                </button>
              )
            )}
          </div>
        </div>
        <ul style={{ margin: '0.75rem 0 0', paddingLeft: '1.25rem', fontSize: '0.9rem' }}>
          {order.items?.map((i) => (
            <li key={i.id}>
              {formatOrderItemName(i)}
              {i.flavors ? ` (${flavorsLabel(i.flavors)})` : ''}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Cozinha — {isMesas ? 'Mesas' : 'Delivery'}</h1>
        <p className="page-desc">
          {isMesas ? 'Pedidos de mesa em preparo. Marque &quot;Pronto p/ mesa&quot; para o garçom buscar em Entregas (Mesas).' : 'Pedidos delivery em preparo. Marque &quot;Pronto p/ entrega&quot; para aparecer em Entregas (Delivery).'}
        </p>
      </header>
      <div className="orders-sections">
        <div className="orders-block">
          <div className="orders-section__list">
            {displayList.length === 0 ? <p className="orders-section__empty">Nenhum pedido em preparo</p> : displayList.map((o) => renderCard(o, isMesas))}
          </div>
        </div>
      </div>
    </div>
  );
}
