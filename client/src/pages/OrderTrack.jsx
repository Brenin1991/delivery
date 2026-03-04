import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { orders } from '../api';
import { formatOrderItemName } from '../utils/orderItemDisplay';

const STATUS_LABELS = {
  pending: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  preparing: 'Em preparo',
  ready: 'Pronto para entrega',
  out_for_delivery: 'Saiu para entrega',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const socketUrl = API_URL.replace(/\/api.*/, '');

export default function OrderTrack() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    orders.track(id).then(setOrder).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!order?.id) return;
    const s = io(socketUrl, { transports: ['websocket', 'polling'] });
    s.emit('order:track', order.id);
    s.on('order:status', (updated) => {
      if (updated.id === order.id) setOrder(updated);
    });
    return () => s.disconnect();
  }, [order?.id]);

  if (loading) return <p className="loading-msg">Carregando...</p>;
  if (error) return <p style={{ color: 'var(--accent)' }}>Erro: {error}</p>;
  if (!order) return null;

  const statusLabel = STATUS_LABELS[order.status] || order.status;

  return (
    <div>
      <h1 className="page-title">Acompanhar pedido</h1>
      <div className="card">
        <p className="muted-text" style={{ fontSize: '0.9rem' }}>Pedido #{order.id.slice(0, 8)}</p>
        <p style={{ fontSize: '1.25rem', fontWeight: 700 }}>
          <span className={`status-badge status-${order.status.replace(/-/g, '_')}`}>
            {statusLabel}
          </span>
        </p>
        <p style={{ marginTop: '0.5rem' }}>Total: R$ {order.total.toFixed(2)}</p>
      </div>
      {order.status === 'out_for_delivery' && order.deliveryUser && (
        <div className="card track-delivery-card">
          <p className="track-delivery-label">Entregador a caminho</p>
          <p style={{ margin: 0, fontWeight: 600 }}>
            {order.deliveryUser.name || order.deliveryUser.phone || 'Entregador'} iniciou a entrega e está a caminho do seu endereço.
          </p>
        </div>
      )}
      {order.status === 'delivered' && (
        <div className="card track-delivery-card track-delivery-card--success">
          <p style={{ margin: 0, fontWeight: 600 }}>✓ Pedido entregue</p>
        </div>
      )}
      <div className="card">
        <h3 style={{ marginBottom: '0.5rem', fontSize: '1rem' }}>Itens</h3>
        {order.items?.map((item) => (
          <div key={item.id} style={{ marginBottom: '0.5rem' }}>
            {formatOrderItemName(item)} - R$ {item.total.toFixed(2)}
          </div>
        ))}
      </div>
      {order.address && (
        <div className="card">
          <h3 style={{ marginBottom: '0.5rem', fontSize: '1rem' }}>Endereço</h3>
          <p>{order.address}{order.complement ? ` — ${order.complement}` : ''}</p>
          {(order.neighborhood || order.balneario || order.city) && (
            <p style={{ marginTop: '0.25rem', color: 'var(--muted)', fontSize: '0.95rem' }}>
              {[order.neighborhood, order.balneario, order.city].filter(Boolean).join(' — ')}
            </p>
          )}
        </div>
      )}
      <Link to="/" className="btn btn-outline btn-block">
        Voltar ao início
      </Link>
    </div>
  );
}
