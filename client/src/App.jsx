import { Routes, Route } from 'react-router-dom';
import { CartProvider } from './context/CartContext';
import Layout from './components/Layout';
import Home from './pages/Home';
import Menu from './pages/Menu';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderTrack from './pages/OrderTrack';
import OrderSuccess from './pages/OrderSuccess';
import MyOrders from './pages/MyOrders';
import Entrega from './pages/Entrega';

export default function App() {
  return (
    <CartProvider>
      <Routes>
        <Route path="/entrega" element={<Entrega />} />
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="cardapio" element={<Menu />} />
          <Route path="carrinho" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="pedido/:id" element={<OrderTrack />} />
          <Route path="pedido-sucesso/:id" element={<OrderSuccess />} />
          <Route path="meus-pedidos" element={<MyOrders />} />
        </Route>
      </Routes>
    </CartProvider>
  );
}
