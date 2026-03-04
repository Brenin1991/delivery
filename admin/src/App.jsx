import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import TitleBar from './components/TitleBar';
import Login from './pages/Login';
import Layout from './components/Layout';
import Orders from './pages/Orders';
import Kitchen from './pages/Kitchen';
import Delivery from './pages/Delivery';
import OrdersDelivered from './pages/OrdersDelivered';
import OrdersCancelled from './pages/OrdersCancelled';
import Products from './pages/Products';
import Combos from './pages/Combos';
import Promotions from './pages/Promotions';
import Balnearios from './pages/Balnearios';
import Cities from './pages/Cities';
import Staff from './pages/Staff';
import Categories from './pages/Categories';
import Flavors from './pages/Flavors';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Tables from './pages/Tables';
import Mesas from './pages/Mesas';
import Pdv from './pages/Pdv';
import Binary from './pages/Binary';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="container">Carregando...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

const isElectron = typeof window !== 'undefined' && window.electronAPI?.isElectron;

export default function App() {
  const content = (
    <AuthProvider>
      <NotificationProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/delivery/pedidos" replace />} />
          <Route path="pedidos" element={<Navigate to="/delivery/pedidos" replace />} />
          <Route path="cozinha" element={<Navigate to="/delivery/cozinha" replace />} />
          <Route path="entregas" element={<Navigate to="/delivery/entregas" replace />} />
          <Route path="entregues" element={<Navigate to="/delivery/finalizados" replace />} />
          <Route path="cancelados" element={<Navigate to="/delivery/cancelados" replace />} />
          <Route path="delivery/pedidos" element={<ProtectedRoute roles={['admin', 'attendant']}><Orders /></ProtectedRoute>} />
          <Route path="delivery/cozinha" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><Kitchen /></ProtectedRoute>} />
          <Route path="delivery/entregas" element={<ProtectedRoute roles={['admin', 'attendant', 'delivery']}><Delivery /></ProtectedRoute>} />
          <Route path="delivery/finalizados" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><OrdersDelivered /></ProtectedRoute>} />
          <Route path="delivery/cancelados" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><OrdersCancelled /></ProtectedRoute>} />
          <Route path="mesas/pedidos" element={<ProtectedRoute roles={['admin', 'attendant']}><Orders /></ProtectedRoute>} />
          <Route path="mesas/cozinha" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><Kitchen /></ProtectedRoute>} />
          <Route path="mesas/entregas" element={<ProtectedRoute roles={['admin', 'attendant', 'delivery']}><Delivery /></ProtectedRoute>} />
          <Route path="mesas/finalizados" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><OrdersDelivered /></ProtectedRoute>} />
          <Route path="mesas/cancelados" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><OrdersCancelled /></ProtectedRoute>} />
          <Route path="relatorios" element={<ProtectedRoute roles={['admin', 'attendant']}><Reports /></ProtectedRoute>} />
          <Route path="mesas" element={<ProtectedRoute roles={['admin']}><Tables /></ProtectedRoute>} />
          <Route path="mesas-garcom" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><Mesas /></ProtectedRoute>} />
          <Route path="pdv" element={<ProtectedRoute roles={['admin', 'attendant', 'kitchen']}><Pdv /></ProtectedRoute>} />
          <Route path="produtos" element={<ProtectedRoute roles={['admin']}><Products /></ProtectedRoute>} />
          <Route path="categorias" element={<ProtectedRoute roles={['admin']}><Categories /></ProtectedRoute>} />
          <Route path="sabores" element={<ProtectedRoute roles={['admin']}><Flavors /></ProtectedRoute>} />
          <Route path="combos" element={<ProtectedRoute roles={['admin']}><Combos /></ProtectedRoute>} />
          <Route path="promocoes" element={<ProtectedRoute roles={['admin']}><Promotions /></ProtectedRoute>} />
          <Route path="cidades" element={<ProtectedRoute roles={['admin']}><Cities /></ProtectedRoute>} />
          <Route path="balnearios" element={<ProtectedRoute roles={['admin']}><Balnearios /></ProtectedRoute>} />
          <Route path="equipe" element={<ProtectedRoute roles={['admin']}><Staff /></ProtectedRoute>} />
          <Route path="configuracoes" element={<ProtectedRoute roles={['admin']}><Settings /></ProtectedRoute>} />
          <Route path="binary" element={<ProtectedRoute roles={['admin', 'attendant']}><Binary /></ProtectedRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </NotificationProvider>
    </AuthProvider>
  );

  if (isElectron) {
    return (
      <div className="electron-app">
        <TitleBar />
        <div className="electron-app__body">{content}</div>
      </div>
    );
  }
  return content;
}
