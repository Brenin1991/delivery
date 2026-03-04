import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { orders } from '../api';
import { formatOrderItemNameOnly } from '../utils/orderItemDisplay';

function mapLink(order) {
  const parts = [order.address];
  if (order.complement) parts.push(order.complement);
  if (order.neighborhood) parts.push(order.neighborhood);
  if (order.balneario) parts.push(order.balneario);
  if (order.city) parts.push(order.city);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`;
}

export default function Entrega() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order');
  const token = searchParams.get('token');

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(!!(orderId && token));
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [starting, setStarting] = useState(false);
  const deliveryStarted = order?.status === 'out_for_delivery';

  useEffect(() => {
    if (!orderId || !token) {
      setError('Link inválido. Use o link enviado pelo administrador.');
      setLoading(false);
      return;
    }
    orders
      .deliveryView(orderId, token)
      .then(setOrder)
      .catch((e) => setError(e.message || 'Link inválido ou expirado.'))
      .finally(() => setLoading(false));
  }, [orderId, token]);

  const handleStart = () => {
    if (!orderId || !token || starting) return;
    setStarting(true);
    setError('');
    orders
      .startDelivery(orderId, token)
      .then((updated) => setOrder(updated))
      .catch((e) => {
        setError(e.message || 'Erro ao iniciar.');
        setStarting(false);
      })
      .finally(() => setStarting(false));
  };

  const handleComplete = () => {
    if (!orderId || !token || completing) return;
    setCompleting(true);
    setError('');
    orders
      .completeDelivery(orderId, token)
      .then(() => setCompleted(true))
      .catch((e) => {
        setError(e.message || 'Erro ao finalizar.');
        setCompleting(false);
      });
  };

  if (loading) {
    return (
      <div className="entrega-page">
        <div className="entrega-card">
          <p className="entrega-loading">Carregando pedido...</p>
        </div>
      </div>
    );
  }

  if (!orderId || !token || error) {
    return (
      <div className="entrega-page">
        <div className="entrega-card">
          <h1 className="entrega-title">Link de entrega</h1>
          <p className="entrega-error">{error || 'Link inválido.'}</p>
        </div>
      </div>
    );
  }

  if (completed || order.status === 'delivered') {
    return (
      <div className="entrega-page">
        <div className="entrega-card entrega-card--success">
          <div className="entrega-success-icon">✓</div>
          <h1 className="entrega-title">Entrega finalizada</h1>
          <p className="entrega-desc">O pedido foi marcado como entregue.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="entrega-page">
      <div className="entrega-card">
        <h1 className="entrega-title">Pedido #{order.id.slice(0, 8)}</h1>

        <section className="entrega-section">
          <h2 className="entrega-section__title">Endereço</h2>
          <p className="entrega-address">
            {order.address}
            {order.complement ? ` — ${order.complement}` : ''}
          </p>
          {(order.neighborhood || order.balneario || order.city) && (
            <p className="entrega-address-secondary">
              {[order.neighborhood, order.balneario, order.city].filter(Boolean).join(' — ')}
            </p>
          )}
          <a
            href={mapLink(order)}
            target="_blank"
            rel="noopener noreferrer"
            className="entrega-maps-btn"
          >
            Abrir no Google Maps
          </a>
        </section>

        <section className="entrega-section">
          <h2 className="entrega-section__title">Cliente</h2>
          <p className="entrega-info">{order.customerName || '—'}</p>
          <a href={`tel:${order.customerPhone}`} className="entrega-phone">
            {order.customerPhone}
          </a>
        </section>

        <section className="entrega-section">
          <h2 className="entrega-section__title">Itens</h2>
          <ul className="entrega-items">
            {order.items?.map((item, i) => (
              <li key={item.id || i}>
                <span className="entrega-item-qty">{item.quantity}x</span>
                <span>{formatOrderItemNameOnly(item)}</span>
              </li>
            ))}
          </ul>
        </section>

        {order.notes && (
          <section className="entrega-section">
            <h2 className="entrega-section__title">Observações</h2>
            <p className="entrega-notes">{order.notes}</p>
          </section>
        )}

        {error && <p className="entrega-error">{error}</p>}

        {!deliveryStarted ? (
          <button
            type="button"
            className="entrega-start-btn"
            onClick={handleStart}
            disabled={starting}
          >
            {starting ? 'Iniciando...' : 'Iniciar entrega'}
          </button>
        ) : (
          <>
            <p className="entrega-status-msg">Entrega em andamento — ao chegar no endereço, finalize abaixo.</p>
            <button
              type="button"
              className="entrega-complete-btn"
              onClick={handleComplete}
              disabled={completing || order.status === 'delivered'}
            >
              {completing ? 'Finalizando...' : 'Finalizar entrega'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
