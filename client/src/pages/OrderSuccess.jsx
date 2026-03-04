import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { orders } from '../api';

export default function OrderSuccess() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);

  useEffect(() => {
    orders.track(id).then(setOrder).catch(() => {});
  }, [id]);

  return (
    <div className="cart-empty" style={{ padding: '2.5rem 1.5rem' }}>
      <h1 className="page-title" style={{ color: 'var(--success)', marginBottom: '0.5rem' }}>Pedido confirmado!</h1>
      <p className="muted-text" style={{ marginBottom: '1.5rem' }}>
        Seu pedido foi recebido e em breve será processado.
      </p>
      {order && (
        <div className="card" style={{ marginBottom: '1.5rem', textAlign: 'left' }}>
          <p><strong>Nº do pedido:</strong> {order.id}</p>
          <p><strong>Total:</strong> R$ {Number(order.total).toFixed(2).replace('.', ',')}</p>
          <p><strong>Status:</strong> {order.status}</p>
        </div>
      )}
      <Link to={`/pedido/${id}`} className="btn btn-primary btn-block" style={{ maxWidth: 280, margin: '0 auto 0.5rem' }}>
        Acompanhar status do pedido
      </Link>
      <Link to="/" className="btn btn-outline btn-block" style={{ maxWidth: 280, margin: '0 auto' }}>
        Fazer novo pedido
      </Link>
    </div>
  );
}
