import { createContext, useContext, useReducer, useEffect } from 'react';

const CartContext = createContext(null);

const STORAGE_KEY = 'delivery_cart';

function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { items: [], customerPhone: '', customerName: '' };
    const data = JSON.parse(raw);
    return {
      items: Array.isArray(data.items) ? data.items : [],
      customerPhone: data.customerPhone || '',
      customerName: data.customerName || '',
    };
  } catch {
    return { items: [], customerPhone: '', customerName: '' };
  }
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD_ITEM': {
      const item = action.payload;
      const key = item.comboId
        ? `combo-${item.comboId}${item.comboCustomization?.length ? '-' + JSON.stringify(item.comboCustomization) : ''}`
        : `product-${item.productId}${item.sizeId ? '-' + item.sizeId : ''}${item.flavors ? '-' + JSON.stringify(item.flavors) : ''}`;
      const existing = state.items.find((i) => i.key === key);
      if (existing) {
        return {
          ...state,
          items: state.items.map((i) =>
            i.key === key ? { ...i, quantity: i.quantity + (item.quantity || 1) } : i
          ),
        };
      }
      return {
        ...state,
        items: [...state.items, { ...item, key, quantity: item.quantity || 1 }],
      };
    }
    case 'UPDATE_QUANTITY':
      return {
        ...state,
        items: state.items.map((i) =>
          i.key === action.key ? { ...i, quantity: Math.max(0, action.quantity) } : i
        ).filter((i) => i.quantity > 0),
      };
    case 'REMOVE_ITEM':
      return { ...state, items: state.items.filter((i) => i.key !== action.key) };
    case 'CLEAR':
      return { ...state, items: [] };
    case 'SET_CUSTOMER':
      return { ...state, customerPhone: action.phone, customerName: action.name };
    default:
      return state;
  }
}

export function CartProvider({ children }) {
  const [state, dispatch] = useReducer(cartReducer, undefined, loadCartFromStorage);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      items: state.items,
      customerPhone: state.customerPhone || '',
      customerName: state.customerName || '',
    }));
  }, [state.items, state.customerPhone, state.customerName]);

  const addItem = (item) => dispatch({ type: 'ADD_ITEM', payload: item });
  const updateQuantity = (key, quantity) => dispatch({ type: 'UPDATE_QUANTITY', key, quantity });
  const removeItem = (key) => dispatch({ type: 'REMOVE_ITEM', key });
  const clearCart = () => dispatch({ type: 'CLEAR' });
  const setCustomer = (phone, name) => dispatch({ type: 'SET_CUSTOMER', phone, name });

  const subtotal = state.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const itemCount = state.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items: state.items,
        customerPhone: state.customerPhone,
        customerName: state.customerName,
        subtotal,
        itemCount,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        setCustomer,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
