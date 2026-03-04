import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { orders } from '../api';

const STORAGE_KEY = 'client_orders';

const STATUS_LABELS = {
  pending: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  preparing: 'Em preparo',
  ready: 'Pronto para entrega',
  out_for_delivery: 'Saiu para entrega',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStoredOrders() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export default function MyOrders() {
  const [list, setList] = useState(() => getStoredOrders());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = getStoredOrders();
    orders
      .my()
      .then((data) => {
        const apiList = Array.isArray(data) ? data : [];
        if (apiList.length > 0) setList(apiList);
        else setList(stored);
      })
      .catch(() => setList(stored))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 className="page-title">Meus pedidos</h1>
      <p className="muted-text" style={{ marginBottom: '1.25rem' }}>
        Acompanhe o status dos seus pedidos
      </p>

      {list.length === 0 ? (
        <div className="card">
          <p className="muted-text" style={{ margin: 0 }}>
            Você ainda não tem pedidos. Faça seu primeiro pedido pelo cardápio.
          </p>
          <Link to="/cardapio" className="btn btn-primary" style={{ marginTop: '1rem', display: 'inline-block' }}>
            Ver cardápio
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {list.map((order) => (
            <Link
              key={order.id}
              to={`/pedido/${order.id}`}
              className="card"
              style={{
                textDecoration: 'none',
                color: 'inherit',
                display: 'block',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong>Pedido #{order.id.slice(0, 8)}</strong>
                  <p className="muted-text" style={{ margin: '0.25rem 0 0', fontSize: '0.9rem' }}>
                    {formatDate(order.createdAt)}
                  </p>
                </div>
                <span
                  className={`status-badge status-${(order.status || '').replace(/-/g, '_')}`}
                  style={{ flexShrink: 0 }}
                >
                  {STATUS_LABELS[order.status] || order.status}
                </span>
              </div>
              <p style={{ margin: '0.5rem 0 0', fontWeight: 600 }}>R$ {Number(order.total).toFixed(2)}</p>
              <p className="muted-text" style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
                Ver detalhes →
              </p>
            </Link>
          ))}
        </div>
      )}

      <Link to="/" className="btn btn-outline btn-block" style={{ marginTop: '1.5rem' }}>
        Voltar ao início
      </Link>
    </div>
  );
}
