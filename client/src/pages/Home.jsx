import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <div className="hero">
      <h1 className="hero__title">Fome de pizza?</h1>
      <p className="hero__subtitle">Cardápio, combos e promoções. Peça e receba em casa.</p>
      <Link to="/cardapio" className="hero__cta">
        Fazer pedido
      </Link>
      <Link to="/meus-pedidos" className="hero__link">
        Meus pedidos
      </Link>
    </div>
  );
}
