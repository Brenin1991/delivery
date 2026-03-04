import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import * as sounds from '../utils/sounds';

const NotificationContext = createContext(null);
const NOTIFICATIONS_STORAGE_KEY = 'admin-notifications';
const MAX_NOTIFICATIONS = 100;

function loadStoredNotifications() {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveNotifications(list) {
  try {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_NOTIFICATIONS)));
  } catch {}
}

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState(() => loadStoredNotifications());
  const [soundOn, setSoundOn] = useState(sounds.isSoundEnabled());
  const [orderEventVersion, setOrderEventVersion] = useState(0);

  useEffect(() => {
    saveNotifications(notifications);
  }, [notifications]);

  const addToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    return id;
  }, []);

  const addToFeed = useCallback((message, type = 'info', meta = {}) => {
    const id = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 9);
    const item = {
      id,
      message,
      type,
      createdAt: Date.now(),
      ...(meta.orderId && { orderId: meta.orderId }),
      ...(meta.orderStatus && { orderStatus: meta.orderStatus }),
    };
    setNotifications((prev) => [item, ...prev].slice(0, MAX_NOTIFICATIONS));
  }, []);

  const clearNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message, type = 'info', options = {}) => {
    const { duration = 4000, sound = true, addToFeed: shouldAddToFeed = true, orderId, orderStatus } = options;
    addToast(message, type, duration);
    if (shouldAddToFeed) addToFeed(message, type, { orderId, orderStatus });
    if (sound && soundOn) {
      if (type === 'success') sounds.playSuccess();
      else if (type === 'error') sounds.playError();
      else if (type === 'newOrder') sounds.playNewOrder();
      else if (type === 'update') sounds.playUpdate();
      else if (type === 'info') sounds.playInfo();
    }
  }, [addToast, addToFeed, soundOn]);

  const triggerOrderEvent = useCallback(() => {
    setOrderEventVersion((v) => v + 1);
  }, []);

  const playSound = useCallback((kind) => {
    if (!soundOn) return;
    if (kind === 'newOrder') sounds.playNewOrder();
    else if (kind === 'update') sounds.playUpdate();
    else if (kind === 'success') sounds.playSuccess();
    else if (kind === 'error') sounds.playError();
    else if (kind === 'info') sounds.playInfo();
  }, [soundOn]);

  const toggleSound = useCallback(() => {
    const next = !soundOn;
    setSoundOn(next);
    sounds.setSoundEnabled(next);
  }, [soundOn]);

  return (
    <NotificationContext.Provider
      value={{
        toasts,
        addToast,
        removeToast,
        notifications,
        clearNotification,
        clearAllNotifications,
        notify,
        playSound,
        soundOn,
        toggleSound,
        orderEventVersion,
        triggerOrderEvent,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider');
  return ctx;
}
