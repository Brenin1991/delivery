import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import ToastContainer from './ToastContainer';
import NotificationPanel from './NotificationPanel';
import NavIcon from './NavIcons';
import { orders as ordersApi } from '../api';
import { io } from 'socket.io-client';

const SIDEBAR_KEY = 'admin-sidebar-open';
const OPERATION_MODE_KEY = 'admin-operation-mode';
const navGroup = (title, links) => ({ title, links });

function getModeFromPath(pathname) {
  if (pathname.startsWith('/pdv')) return 'pdv';
  if (pathname.startsWith('/mesas') || pathname === '/mesas-garcom') return 'mesas';
  return 'delivery';
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const socketUrl = API_URL.replace(/\/api.*/, '');

function computeOrderCounts(list) {
  const arr = Array.isArray(list) ? list : [];
  const delivery = arr.filter((o) => !o.tableId);
  const mesas = arr.filter((o) => !!o.tableId);
  const counts = (items) => ({
    pedidos: items.filter((o) => ['pending', 'confirmed', 'preparing', 'out_for_delivery'].includes(o.status)).length,
    cozinha: items.filter((o) => o.status === 'preparing').length,
    entregas: items.filter((o) => o.status === 'ready' || o.status === 'out_for_delivery').length,
    entregues: items.filter((o) => o.status === 'delivered').length,
    cancelados: items.filter((o) => o.status === 'cancelled').length,
  });
  return { delivery: counts(delivery), mesas: counts(mesas) };
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { notify, soundOn, toggleSound, triggerOrderEvent } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const [operationMode, setOperationMode] = useState(() => {
    try {
      const v = localStorage.getItem(OPERATION_MODE_KEY);
      if (v === 'delivery' || v === 'mesas' || v === 'pdv') return v;
    } catch {}
    return 'delivery';
  });
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const v = localStorage.getItem(SIDEBAR_KEY);
      return v !== 'false';
    } catch {
      return true;
    }
  });
  const [orderCounts, setOrderCounts] = useState({
    delivery: { pedidos: 0, cozinha: 0, entregas: 0, entregues: 0, cancelados: 0 },
    mesas: { pedidos: 0, cozinha: 0, entregas: 0, entregues: 0, cancelados: 0 },
  });

  const fetchOrderCounts = () => {
    ordersApi
      .list()
      .then((data) => setOrderCounts(computeOrderCounts(data)))
      .catch(() => {});
  };

  useEffect(() => {
    fetchOrderCounts();
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('adminToken');
    if (!token) return;
    const s = io(socketUrl, { auth: { token }, transports: ['websocket', 'polling'] });
    s.on('connect', () => s.emit('join:admin'));
    s.on('order:new', (order) => {
      const code = order?.id?.slice(0, 8) || '';
      notify(`Novo pedido #${code} recebido!`, 'newOrder', {
        orderId: order?.id,
        orderStatus: order?.status || 'pending',
      });
      triggerOrderEvent();
      fetchOrderCounts();
    });
    s.on('order:updated', (updatedOrder) => {
      const code = updatedOrder?.id?.slice(0, 8) || '';
      if (updatedOrder?.status === 'out_for_delivery' && updatedOrder?.deliveryUser) {
        const name = updatedOrder.deliveryUser.name || updatedOrder.deliveryUser.phone || 'Entregador';
        notify(`${name} iniciou a entrega do pedido #${code}`, 'update', {
          orderId: updatedOrder.id,
          orderStatus: 'out_for_delivery',
        });
      } else if (updatedOrder?.status === 'delivered') {
        notify(`Pedido #${code} foi entregue`, 'success', {
          orderId: updatedOrder.id,
          orderStatus: 'delivered',
        });
      } else {
        notify('Pedido atualizado', 'update', { addToFeed: false });
      }
      triggerOrderEvent();
      fetchOrderCounts();
    });
    return () => s.disconnect();
  }, [notify, triggerOrderEvent]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(sidebarOpen));
    } catch {}
  }, [sidebarOpen]);

  useEffect(() => {
    const mode = getModeFromPath(location.pathname);
    setOperationMode(mode);
    try {
      localStorage.setItem(OPERATION_MODE_KEY, mode);
    } catch {}
  }, [location.pathname]);

  const setModeAndNavigate = (mode) => {
    setOperationMode(mode);
    try {
      localStorage.setItem(OPERATION_MODE_KEY, mode);
    } catch {}
    if (mode === 'delivery') navigate('/delivery/pedidos');
    else if (mode === 'mesas') navigate('/mesas-garcom');
    else navigate('/pdv');
  };

  const isAdmin = user?.role === 'admin';

  const deliveryGroup = navGroup('Delivery', [
    { to: '/delivery/pedidos', label: 'Pedidos', countKey: 'delivery', countSubKey: 'pedidos' },
    { to: '/delivery/cozinha', label: 'Cozinha', countKey: 'delivery', countSubKey: 'cozinha' },
    { to: '/delivery/entregas', label: 'Entregas', countKey: 'delivery', countSubKey: 'entregas' },
    { to: '/delivery/finalizados', label: 'Finalizados', countKey: 'delivery', countSubKey: 'entregues' },
    { to: '/delivery/cancelados', label: 'Cancelados', countKey: 'delivery', countSubKey: 'cancelados' },
  ]);
  const mesasGroup = navGroup('Mesas', [
    { to: '/mesas-garcom', label: 'Mesas (garçom)' },
    { to: '/pdv', label: 'PDV' },
    { to: '/mesas/pedidos', label: 'Pedidos', countKey: 'mesas', countSubKey: 'pedidos' },
    { to: '/mesas/cozinha', label: 'Cozinha', countKey: 'mesas', countSubKey: 'cozinha' },
    { to: '/mesas/entregas', label: 'Entregas', countKey: 'mesas', countSubKey: 'entregas' },
    { to: '/mesas/finalizados', label: 'Finalizados', countKey: 'mesas', countSubKey: 'entregues' },
    { to: '/mesas/cancelados', label: 'Cancelados', countKey: 'mesas', countSubKey: 'cancelados' },
  ]);
  const pdvGroup = navGroup('PDV', [
    { to: '/pdv', label: 'PDV' },
    { to: '/mesas-garcom', label: 'Mesas (garçom)' },
  ]);

  const activeOperationGroup = operationMode === 'pdv' ? pdvGroup : operationMode === 'mesas' ? mesasGroup : deliveryGroup;
  const groups = [
    activeOperationGroup,
    navGroup('Relatórios', [{ to: '/relatorios', label: 'Relatórios' }]),
    ...(isAdmin
      ? [
          navGroup('Cadastros', [
            { to: '/produtos', label: 'Produtos' },
            { to: '/categorias', label: 'Categorias' },
            { to: '/sabores', label: 'Sabores' },
            { to: '/combos', label: 'Combos' },
            { to: '/promocoes', label: 'Promoções' },
            { to: '/mesas', label: 'Mesas' },
          ]),
          navGroup('Entrega', [
            { to: '/cidades', label: 'Cidades' },
            { to: '/balnearios', label: 'Áreas de entrega' },
          ]),
          navGroup('Sistema', [
            { to: '/equipe', label: 'Equipe' },
            { to: '/configuracoes', label: 'Configurações' },
            { to: '/binary', label: 'Baixar app' },
          ]),
        ]
      : []),
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className={`admin-layout ${sidebarOpen ? '' : 'admin-layout--sidebar-closed'}`}>
      <aside className={`admin-sidebar ${sidebarOpen ? '' : 'admin-sidebar--closed'}`} aria-hidden={!sidebarOpen}>
        <div className="admin-sidebar__brand">
          <span className="admin-sidebar__logo">◎</span>
          <span className="admin-sidebar__title">Gestão</span>
        </div>
        <button
          type="button"
          className="admin-sidebar__toggle"
          onClick={() => setSidebarOpen(false)}
          aria-label="Recolher menu"
          title="Recolher menu"
        >
          ←
        </button>
        <nav className="admin-sidebar__nav">
          {groups.map((g) => (
            <div key={g.title} className="admin-nav-group">
              <div className="admin-nav-group__title">{g.title}</div>
              {g.links.map(({ to, label, countKey, countSubKey }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `admin-nav-link ${isActive ? 'admin-nav-link--active' : ''}`
                  }
                >
                  <NavIcon path={to} />
                  <span className="admin-nav-link__text">{label}</span>
                  {countKey != null && countSubKey != null && (
                    <span className="admin-nav-link__count" aria-label={`${orderCounts[countKey]?.[countSubKey] ?? 0} itens`}>
                      {orderCounts[countKey]?.[countSubKey] ?? 0}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="admin-sidebar__footer">
          <div className="admin-user">
            <span className="admin-user__name">{user?.name || user?.phone}</span>
            <span className="admin-user__role">{user?.role}</span>
          </div>
          <div className="admin-sidebar__actions">
            <button
              type="button"
              className={`sound-toggle ${soundOn ? '' : 'muted'}`}
              onClick={toggleSound}
              title={soundOn ? 'Desativar sons' : 'Ativar sons'}
              aria-label={soundOn ? 'Desativar sons' : 'Ativar sons'}
            >
              {soundOn ? '🔔' : '🔕'}
            </button>
            <button type="button" className="admin-logout" onClick={handleLogout}>
              Sair
            </button>
          </div>
        </div>
      </aside>
      {!sidebarOpen && (
        <button
          type="button"
          className="admin-sidebar__open-btn"
          onClick={() => setSidebarOpen(true)}
          aria-label="Abrir menu"
          title="Abrir menu"
        >
          ☰
        </button>
      )}
      <div className="admin-body">
        <header className="admin-header">
          <div className="admin-header__operation-switcher" role="group" aria-label="Modo de operação">
            <button
              type="button"
              className={`admin-operation-btn ${operationMode === 'delivery' ? 'admin-operation-btn--active' : ''}`}
              onClick={() => setModeAndNavigate('delivery')}
            >
              Delivery
            </button>
            <button
              type="button"
              className={`admin-operation-btn ${operationMode === 'mesas' ? 'admin-operation-btn--active' : ''}`}
              onClick={() => setModeAndNavigate('mesas')}
            >
              Mesas
            </button>
            <button
              type="button"
              className={`admin-operation-btn ${operationMode === 'pdv' ? 'admin-operation-btn--active' : ''}`}
              onClick={() => setModeAndNavigate('pdv')}
            >
              PDV
            </button>
          </div>
          <NotificationPanel />
        </header>
        <main className="admin-main">
          <Outlet />
          <ToastContainer />
        </main>
      </div>
    </div>
  );
}
