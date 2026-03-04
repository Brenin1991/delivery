import { Outlet, Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';

export default function Layout() {
  const { itemCount, subtotal } = useCart();

  return (
    <>
      <header className="app-header">
        <div className="app-header__inner">
          <Link to="/" className="app-header__logo">
            Pizzaria<span>.</span>
          </Link>
          <nav className="app-header__nav">
            <Link to="/meus-pedidos" className="app-header__nav-link">Meus pedidos</Link>
            <Link to="/carrinho" className="app-header__cart">
            Carrinho
            {itemCount > 0 && (
              <span className="app-header__cart-badge">{itemCount}</span>
            )}
          </Link>
          </nav>
        </div>
      </header>
      <div className="container">
        <main className="app-main">
          <Outlet />
        </main>
      </div>
    </>
  );
}
