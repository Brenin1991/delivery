import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext';

function timeAgo(ms) {
  const sec = Math.floor((Date.now() - ms) / 1000);
  if (sec < 60) return 'Agora';
  const min = Math.floor(sec / 60);
  if (min < 60) return min === 1 ? '1 min' : `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? '1 h' : `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? '1 dia' : `${d} dias`;
}

function routeForOrderStatus(status) {
  switch (status) {
    case 'pending':
    case 'confirmed':
      return '/pedidos';
    case 'preparing':
      return '/cozinha';
    case 'ready':
    case 'out_for_delivery':
      return '/entregas';
    case 'delivered':
      return '/entregues';
    case 'cancelled':
      return '/cancelados';
    default:
      return '/pedidos';
  }
}

export default function NotificationPanel() {
  const navigate = useNavigate();
  const { notifications, clearNotification, clearAllNotifications } = useNotifications();
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const btnRef = useRef(null);

  const handleNotificationClick = (n) => (e) => {
    if (e.target.closest('.notification-item__remove')) return;
    if (n.orderId) {
      const route = routeForOrderStatus(n.orderStatus);
      navigate(route, { state: { openOrderId: n.orderId } });
      setOpen(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside, true);
    return () => document.removeEventListener('click', handleClickOutside, true);
  }, [open]);

  return (
    <div className="notification-panel-wrapper">
      <button
        ref={btnRef}
        type="button"
        className="notification-bell"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? 'Fechar notificações' : 'Abrir notificações'}
        title="Notificações"
      >
        <span className="notification-bell__icon" aria-hidden>🔔</span>
        {notifications.length > 0 && (
          <span className="notification-bell__badge" aria-label={`${notifications.length} notificações`}>
            {notifications.length > 99 ? '99+' : notifications.length}
          </span>
        )}
      </button>
      {open && (
        <div ref={panelRef} className="notification-dropdown" role="dialog" aria-label="Centro de notificações">
          <div className="notification-dropdown__header">
            <span className="notification-dropdown__title">Notificações</span>
            {notifications.length > 0 && (
              <button
                type="button"
                className="notification-dropdown__clear-all"
                onClick={clearAllNotifications}
              >
                Limpar todas
              </button>
            )}
          </div>
          <div className="notification-dropdown__list">
            {notifications.length === 0 ? (
              <div className="notification-dropdown__empty">Nenhuma notificação</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`notification-item notification-item--${n.type} ${n.orderId ? 'notification-item--clickable' : ''}`}
                  role="article"
                  onClick={handleNotificationClick(n)}
                >
                  <p className="notification-item__message">{n.message}</p>
                  <div className="notification-item__meta">
                    <span className="notification-item__time">{timeAgo(n.createdAt)}</span>
                    <button
                      type="button"
                      className="notification-item__remove"
                      onClick={(e) => { e.stopPropagation(); clearNotification(n.id); }}
                      aria-label="Remover notificação"
                      title="Remover"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
