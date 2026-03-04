import { useNotifications } from '../context/NotificationContext';

export default function ToastContainer() {
  const { toasts, removeToast } = useNotifications();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" role="region" aria-label="Notificações">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast toast--${t.type}`}
          role="alert"
          onClick={() => removeToast(t.id)}
        >
          <span className="toast__message">{t.message}</span>
        </div>
      ))}
    </div>
  );
}
