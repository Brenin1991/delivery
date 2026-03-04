import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';

function formatPrice(value) {
  return Number(value).toFixed(2).replace('.', ',');
}

export default function Cart() {
  const { items, subtotal, updateQuantity, removeItem } = useCart();

  if (items.length === 0) {
    return (
      <div className="cart-empty">
        <p className="cart-empty__text">Seu carrinho está vazio.</p>
        <Link to="/cardapio" className="btn btn-primary">
          Ver cardápio
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Carrinho</h1>
      <p className="muted-text" style={{ marginBottom: '1.25rem' }}>{items.length} {items.length === 1 ? 'item' : 'itens'}</p>
      {items.map((item) => (
        <div key={item.key} className="cart-item">
          <div className="cart-item__info">
            <div className="cart-item__name">{item.name}{item.sizeName ? ` - ${item.sizeName}` : ''}</div>
            {item.flavors && Array.isArray(item.flavors) && item.flavors.length > 0 && (
              <p className="muted-text" style={{ fontSize: '0.85rem', margin: '0.2rem 0 0 0' }}>
                Sabores: {item.flavors.join(', ')}
              </p>
            )}
            {item.comboCustomization && item.comboCustomization.length > 0 && (
              <p className="muted-text" style={{ fontSize: '0.85rem', margin: '0.2rem 0 0 0' }}>
                {item.comboCustomization.map((cc) => {
                  const label = cc.productName || 'Item';
                  const detail = [cc.sizeName, (cc.flavors || []).join(', ')].filter(Boolean).join(': ') || null;
                  const prefix = cc.slotLabel ? `${cc.slotLabel}: ` : '';
                  return prefix + label + (detail ? ` (${detail})` : '');
                }).join(' · ')}
              </p>
            )}
            <div className="cart-item__price">R$ {formatPrice(item.unitPrice * item.quantity)}</div>
          </div>
          <div className="cart-item__actions">
            <button
              type="button"
              className="cart-item__btn"
              onClick={() => updateQuantity(item.key, item.quantity - 1)}
              aria-label="Diminuir"
            >
              −
            </button>
            <span className="cart-item__qty">{item.quantity}</span>
            <button
              type="button"
              className="cart-item__btn"
              onClick={() => updateQuantity(item.key, item.quantity + 1)}
              aria-label="Aumentar"
            >
              +
            </button>
            <button
              type="button"
              className="cart-item__btn cart-item__btn--remove"
              onClick={() => removeItem(item.key)}
              aria-label="Remover"
            >
              Remover
            </button>
          </div>
        </div>
      ))}
      <div className="cart-summary">
        <div className="cart-summary__row">
          <span>Subtotal</span>
          <strong>R$ {formatPrice(subtotal)}</strong>
        </div>
        <p className="muted-text" style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
          Frete calculado no checkout conforme endereço.
        </p>
        <div className="cart-summary__row cart-summary__total">
          <span>Total</span>
          <span>R$ {formatPrice(subtotal)}</span>
        </div>
      </div>
      <Link to="/checkout" className="btn btn-primary btn-block" style={{ marginTop: '1rem' }}>
        Finalizar pedido
      </Link>
    </div>
  );
}
