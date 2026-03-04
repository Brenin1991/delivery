import { useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { tables as tablesApi, orders as ordersApi, products as productsApi, combos as combosApi, flavors as flavorsApi, imageUrl } from '../api';
import { useNotifications } from '../context/NotificationContext';
import { printRecibo, printReciboPessoa, printReciboPessoaEqual, printComanda } from '../utils/comandaHtml';
import { formatOrderItemName } from '../utils/orderItemDisplay';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const socketUrl = API_URL.replace(/\/api.*/, '');

function formatPrice(v) {
  return Number(v).toFixed(2).replace('.', ',');
}

function getCustomizableComboItems(combo) {
  return (combo?.items || []).filter((ci) => ci.product?.sizes?.length > 0);
}

function getComboPrice(combo, comboCustomization = null) {
  if (!combo) return 0;
  if (combo.priceMode !== 'from_items') return Number(combo.price) || 0;
  const items = combo.items || [];
  let total = 0;
  for (const it of items) {
    const p = it.product;
    const qty = Number(it.quantity) || 1;
    let unit = 0;
    if (p?.sizes?.length) {
      const custom = Array.isArray(comboCustomization) ? comboCustomization.find((x) => x.productId === p.id) : null;
      const size = custom?.sizeId && p.sizes.find((s) => s.id === custom.sizeId);
      unit = size ? size.price : Math.min(...p.sizes.map((s) => s.price));
    } else {
      unit = Number(p?.price) || 0;
    }
    total += unit * qty;
  }
  return total;
}

function isChoiceCombo(combo) {
  return combo?.comboType === 'choice';
}

function getChoiceComboPrice(combo, selectionsPerSlot) {
  if (!combo) return 0;
  if (combo.priceMode !== 'from_items') return Number(combo.price) || 0;
  let total = 0;
  for (const arr of selectionsPerSlot || []) {
    for (const sel of arr || []) {
      const p = sel.product;
      if (!p) continue;
      if (p.sizes?.length && sel.size) total += sel.size.price;
      else total += Number(p?.price) || 0;
    }
  }
  return total;
}

function productsForSlot(productsList, category) {
  const key = (category || '').toLowerCase().trim() || 'outro';
  const seen = new Set();
  return productsList.filter((p) => {
    if (seen.has(p.id)) return false;
    if (((p.category || '').toLowerCase().trim() || 'outro') !== key) return false;
    seen.add(p.id);
    return true;
  });
}

function getUniqueChoiceSlots(combo) {
  const raw = combo?.choiceSlots || [];
  const seen = new Set();
  return raw.filter((slot) => {
    const id = slot.id || `${slot.sortOrder}-${slot.label}-${slot.category}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

const OCIOSO_MINUTES = 30;

/** Status: livre, consumindo (pedido em andamento), ocioso (servido há muito tempo, aguardando pagamento) */
function getTableStatus(orderList) {
  if (!Array.isArray(orderList) || orderList.length === 0) return 'livre';
  const hasActive = orderList.some((o) => o.status !== 'served');
  if (hasActive) return 'consumindo';
  const servedOrders = orderList.filter((o) => o.status === 'served');
  const lastUpdated = servedOrders.reduce((max, o) => {
    const t = o.updatedAt ? new Date(o.updatedAt).getTime() : 0;
    return t > max ? t : max;
  }, 0);
  const minutesAgo = (Date.now() - lastUpdated) / (60 * 1000);
  return minutesAgo >= OCIOSO_MINUTES ? 'ocioso' : 'consumindo';
}

// Ícones estilo placa de trânsito: silhuetas sólidas, geométricas, reconhecíveis
const IconMesa = ({ className }) => (
  <svg className={className} viewBox="0 0 48 48" fill="currentColor" aria-hidden>
    <rect x="4" y="20" width="40" height="8" rx="2" />
    <rect x="12" y="28" width="5" height="16" rx="1" />
    <rect x="31" y="28" width="5" height="16" rx="1" />
  </svg>
);

const IconConsumindo = ({ className }) => (
  <svg className={className} viewBox="0 0 48 48" fill="currentColor" aria-hidden>
    <rect x="4" y="22" width="40" height="7" rx="2" />
    <rect x="12" y="29" width="5" height="14" rx="1" />
    <rect x="31" y="29" width="5" height="14" rx="1" />
    <circle cx="14" cy="12" r="6" />
    <rect x="12" y="18" width="4" height="10" rx="1" />
    <circle cx="34" cy="12" r="6" />
    <rect x="32" y="18" width="4" height="10" rx="1" />
  </svg>
);

const IconOcioso = ({ className }) => (
  <svg className={className} viewBox="0 0 48 48" fill="currentColor" aria-hidden>
    <rect x="4" y="22" width="40" height="7" rx="2" />
    <rect x="12" y="29" width="5" height="14" rx="1" />
    <rect x="31" y="29" width="5" height="14" rx="1" />
    <circle cx="14" cy="12" r="6" />
    <rect x="12" y="18" width="4" height="10" rx="1" />
    <circle cx="34" cy="12" r="6" />
    <rect x="32" y="18" width="4" height="10" rx="1" />
    <circle cx="24" cy="34" r="7" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <line x1="24" y1="30" x2="24" y2="34" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <line x1="24" y1="34" x2="28" y2="34" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export default function Mesas() {
  const { notify } = useNotifications();
  const [tables, setTables] = useState([]);
  const [tableOrders, setTableOrders] = useState({});
  const [products, setProducts] = useState([]);
  const [productsForComboList, setProductsForComboList] = useState([]);
  const [combos, setCombos] = useState([]);
  const [flavorsList, setFlavorsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [cart, setCart] = useState([]);
  const [sending, setSending] = useState(false);

  const [pizzaModal, setPizzaModal] = useState({ open: false, product: null });
  const [selectedSize, setSelectedSize] = useState(null);
  const [selectedFlavors, setSelectedFlavors] = useState([]);

  const [comboModal, setComboModal] = useState({ open: false, combo: null });
  const [comboModalSelections, setComboModalSelections] = useState([]);

  const [choiceComboModal, setChoiceComboModal] = useState({ open: false, combo: null });
  const [choiceComboSelections, setChoiceComboSelections] = useState([]);

  const [menuFilter, setMenuFilter] = useState('');

  const [pdvOpen, setPdvOpen] = useState(false);
  const [pdvPaymentMethod, setPdvPaymentMethod] = useState('money');
  const [pdvAmountReceived, setPdvAmountReceived] = useState('');
  const [pdvSplitCount, setPdvSplitCount] = useState(1);
  const [pdvSplitByItems, setPdvSplitByItems] = useState(false);
  const [pdvNumPeopleItems, setPdvNumPeopleItems] = useState(2);
  const [pdvItemPayer, setPdvItemPayer] = useState([]);
  const [pdvPersonPaymentMethod, setPdvPersonPaymentMethod] = useState(['money', 'money']);
  const [pdvPersonAmountReceived, setPdvPersonAmountReceived] = useState(['', '']);
  const [pdvPersonConfirmed, setPdvPersonConfirmed] = useState([false, false]);
  const pdvStateOrderIdRef = useRef(null);

  const tableOrdersArray = selectedTableId ? (tableOrders[selectedTableId] ?? null) : null;
  const ordersArray = Array.isArray(tableOrdersArray) ? tableOrdersArray : [];
  const selectedOrder = ordersArray.length > 0
    ? {
        id: ordersArray[0].id,
        table: ordersArray[0].table,
        customerName: ordersArray[0].customerName,
        status: ordersArray[0].status,
        comandaPrintedItemsCount: ordersArray[0].comandaPrintedItemsCount,
        items: ordersArray.flatMap((o) => o.items || []),
        total: ordersArray.reduce((s, o) => s + Number(o.total || 0), 0),
        _orderIds: ordersArray.map((o) => o.id),
      }
    : null;

  const menuFilterNorm = (menuFilter || '').trim().toLowerCase();
  const filteredProducts = products.filter(
    (p) => p.active !== false && p.comboOnly !== true && (!menuFilterNorm || (p.name || '').toLowerCase().includes(menuFilterNorm))
  );
  const filteredCombos = combos.filter(
    (c) => c.active !== false && (!menuFilterNorm || (c.name || '').toLowerCase().includes(menuFilterNorm))
  );
  const customizableItems = comboModal.combo ? getCustomizableComboItems(comboModal.combo) : [];

  const fetchAll = useCallback(() => {
    setLoading(true);
    Promise.all([
      tablesApi.list(),
      productsApi.listForMesas().then((p) => setProducts(p || [])),
      productsApi.listForCombo().then((p) => setProductsForComboList(p || [])),
      combosApi.listForMesas().then((c) => setCombos(c || [])),
      flavorsApi.list().then((f) => setFlavorsList(Array.isArray(f) ? f : [])),
    ])
      .then(([t]) => {
        setTables(t || []);
        return t || [];
      })
      .then((tList) => Promise.all(tList.map((t) => ordersApi.getByTable(t.id).then((arr) => ({ id: t.id, orders: Array.isArray(arr) ? arr : [] })))))
      .then((pairs) => {
        const map = {};
        pairs.forEach(({ id, orders }) => { map[id] = orders; });
        setTableOrders(map);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const token = localStorage.getItem('adminToken');
    if (!token) return;
    const s = io(socketUrl, { auth: { token }, transports: ['websocket', 'polling'] });
    s.on('connect', () => s.emit('join:tables'));
    s.on('table:order_updated', (order) => {
      if (order?.tableId) {
        ordersApi.getByTable(order.tableId).then((arr) => {
          setTableOrders((prev) => ({ ...prev, [order.tableId]: Array.isArray(arr) ? arr : [] }));
        });
      }
    });
    s.on('table:closed', ({ tableId }) => {
      setTableOrders((prev) => ({ ...prev, [tableId]: [] }));
      if (selectedTableId === tableId) setSelectedTableId(null);
    });
    return () => s.disconnect();
  }, [selectedTableId]);

  const addToCart = (item) => {
    setCart((prev) => [...prev, { ...item, quantity: 1 }]);
  };

  const openPizzaModal = (p) => {
    setPizzaModal({ open: true, product: p });
    setSelectedSize(null);
    setSelectedFlavors([]);
  };

  const closePizzaModal = () => {
    setPizzaModal({ open: false, product: null });
    setSelectedSize(null);
    setSelectedFlavors([]);
  };

  const toggleFlavor = (name) => {
    const max = selectedSize?.maxFlavors ?? 0;
    setSelectedFlavors((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : prev.length < max ? [...prev, name] : prev
    );
  };

  const canAddPizza = () => {
    if (!selectedSize) return false;
    const max = selectedSize.maxFlavors ?? 0;
    if (max === 0) return true;
    return selectedFlavors.length >= 1 && selectedFlavors.length <= max;
  };

  const addPizzaToCart = () => {
    if (!pizzaModal.product || !selectedSize) return;
    addToCart({
      productId: pizzaModal.product.id,
      name: pizzaModal.product.name,
      sizeId: selectedSize.id,
      sizeName: selectedSize.name,
      unitPrice: selectedSize.price,
      flavors: selectedFlavors.length ? selectedFlavors : undefined,
    });
    closePizzaModal();
  };

  const addProductSimple = (p) => {
    addToCart({
      productId: p.id,
      name: p.name,
      unitPrice: p.price,
    });
  };

  const openComboModal = (c) => {
    const items = getCustomizableComboItems(c);
    setComboModal({ open: true, combo: c });
    setComboModalSelections(items.map(() => ({ size: null, flavors: [] })));
  };

  const closeComboModal = () => {
    setComboModal({ open: false, combo: null });
    setComboModalSelections([]);
  };

  const setComboSelectionSize = (index, size) => {
    setComboModalSelections((prev) =>
      prev.map((s, i) => (i === index ? { ...s, size, flavors: [] } : s))
    );
  };

  const toggleComboFlavor = (index, flavorName) => {
    const size = comboModalSelections[index]?.size;
    const max = size?.maxFlavors ?? 0;
    setComboModalSelections((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s;
        const next = s.flavors.includes(flavorName)
          ? s.flavors.filter((x) => x !== flavorName)
          : s.flavors.length < max ? [...s.flavors, flavorName] : s.flavors;
        return { ...s, flavors: next };
      })
    );
  };

  const canAddCombo = () => {
    if (!comboModal.combo || customizableItems.length === 0) return true;
    return comboModalSelections.every((sel, i) => {
      if (!sel.size) return false;
      const max = sel.size.maxFlavors ?? 0;
      if (max === 0) return true;
      return sel.flavors.length >= 1 && sel.flavors.length <= max;
    });
  };

  const addComboToCart = () => {
    if (!comboModal.combo) return;
    const combo = comboModal.combo;
    const customization =
      customizableItems.length > 0
        ? customizableItems.map((ci, i) => ({
            productId: ci.product.id,
            productName: ci.product?.name ?? '',
            sizeId: comboModalSelections[i]?.size?.id ?? null,
            sizeName: comboModalSelections[i]?.size?.name ?? null,
            flavors: comboModalSelections[i]?.flavors ?? [],
          }))
        : null;
    const unitPrice = getComboPrice(combo, customization);
    addToCart({
      comboId: combo.id,
      name: combo.name,
      unitPrice,
      comboCustomization: customization?.length ? customization : undefined,
    });
    closeComboModal();
  };

  const handleAddCombo = (c) => {
    if (isChoiceCombo(c)) {
      const uniqueSlots = getUniqueChoiceSlots(c);
      setChoiceComboModal({ open: true, combo: c });
      setChoiceComboSelections(uniqueSlots.map(() => []));
      return;
    }
    const items = getCustomizableComboItems(c);
    if (items.length > 0) {
      openComboModal(c);
      return;
    }
    const unitPrice = getComboPrice(c);
    addToCart({ comboId: c.id, name: c.name, unitPrice });
  };

  const closeChoiceComboModal = () => {
    setChoiceComboModal({ open: false, combo: null });
    setChoiceComboSelections([]);
  };

  const addChoiceSlotSelection = (slotIndex, product) => {
    setChoiceComboSelections((prev) =>
      prev.map((arr, i) => (i === slotIndex ? [...arr, { product, size: null, flavors: [] }] : arr))
    );
  };

  const setChoiceSlotProduct = (slotIndex, itemIndex, product) => {
    setChoiceComboSelections((prev) =>
      prev.map((arr, i) => {
        if (i !== slotIndex) return arr;
        const next = [...arr];
        if (itemIndex >= next.length) next.push({ product, size: null, flavors: [] });
        else next[itemIndex] = { ...next[itemIndex], product, size: null, flavors: [] };
        return next;
      })
    );
  };

  const setChoiceSlotSize = (slotIndex, itemIndex, size) => {
    setChoiceComboSelections((prev) =>
      prev.map((arr, i) => {
        if (i !== slotIndex || itemIndex >= arr.length) return arr;
        const next = [...arr];
        next[itemIndex] = { ...next[itemIndex], size, flavors: [] };
        return next;
      })
    );
  };

  const toggleChoiceSlotFlavor = (slotIndex, itemIndex, flavorName) => {
    const arr = choiceComboSelections[slotIndex];
    const sel = arr?.[itemIndex];
    if (!sel?.size) return;
    const max = sel.size.maxFlavors ?? 0;
    setChoiceComboSelections((prev) =>
      prev.map((arr2, i) => {
        if (i !== slotIndex || itemIndex >= arr2.length) return arr2;
        const next = [...arr2];
        const s = next[itemIndex];
        const flavors = s.flavors.includes(flavorName)
          ? s.flavors.filter((x) => x !== flavorName)
          : s.flavors.length < max ? [...s.flavors, flavorName] : s.flavors;
        next[itemIndex] = { ...s, flavors };
        return next;
      })
    );
  };

  const removeChoiceSlotSelection = (slotIndex, itemIndex) => {
    setChoiceComboSelections((prev) =>
      prev.map((arr, i) => (i === slotIndex ? arr.filter((_, j) => j !== itemIndex) : arr))
    );
  };

  const canAddChoiceCombo = () => {
    if (!choiceComboModal.combo || !choiceComboSelections.length) return false;
    const slots = getUniqueChoiceSlots(choiceComboModal.combo);
    return choiceComboSelections.every((arr, i) => {
      const slot = slots[i];
      const required = slot?.required !== false;
      const max = Math.max(1, slot?.maxSelections ?? 1);
      if (required && (arr.length < 1 || arr.length > max)) return false;
      if (!required && arr.length > max) return false;
      return arr.every((sel) => {
        if (!sel.product) return false;
        if (sel.product.sizes?.length) {
          if (!sel.size) return false;
          const m = sel.size.maxFlavors ?? 0;
          return m === 0 || (sel.flavors.length >= 1 && sel.flavors.length <= m);
        }
        return true;
      });
    });
  };

  const addChoiceComboToCart = () => {
    if (!choiceComboModal.combo || !canAddChoiceCombo()) return;
    const combo = choiceComboModal.combo;
    const slots = getUniqueChoiceSlots(combo);
    const customization = [];
    choiceComboSelections.forEach((arr, i) => {
      (arr || []).forEach((sel) => {
        customization.push({
          slotId: slots[i]?.id,
          slotLabel: slots[i]?.label,
          productId: sel.product.id,
          productName: sel.product?.name ?? '',
          sizeId: sel.size?.id ?? null,
          sizeName: sel.size?.name ?? null,
          flavors: sel.flavors ?? [],
        });
      });
    });
    const unitPrice = getChoiceComboPrice(combo, choiceComboSelections);
    addToCart({
      comboId: combo.id,
      name: combo.name,
      unitPrice,
      comboCustomization: customization,
    });
    closeChoiceComboModal();
  };

  const removeFromCart = (index) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const buildItemPayload = (item) => {
    const base = {
      productId: item.productId || undefined,
      comboId: item.comboId || undefined,
      name: item.name,
      quantity: item.quantity ?? 1,
      unitPrice: item.unitPrice,
      sizeId: item.sizeId || undefined,
      sizeName: item.sizeName || undefined,
      flavors: item.flavors ?? undefined,
      comboCustomization: item.comboCustomization ?? undefined,
    };
    return base;
  };

  const addItemsToOrder = async () => {
    if (!selectedTableId || !cart.length) return;
    const orders = ordersArray;
    const canAddToLast = orders.length > 0 && ['pending', 'confirmed', 'preparing'].includes(orders[orders.length - 1].status);
    setSending(true);
    try {
      const items = cart.map(buildItemPayload);
      if (canAddToLast) {
        const lastOrder = orders[orders.length - 1];
        const updated = await ordersApi.addTableItems(lastOrder.id, items);
        const nextOrders = orders.slice(0, -1).concat(updated);
        setTableOrders((prev) => ({ ...prev, [selectedTableId]: nextOrders }));
        notify('Itens adicionados ao pedido', 'success');
      } else {
        const table = tables.find((t) => t.id === selectedTableId);
        const newOrder = await ordersApi.createTableOrder({
          tableId: selectedTableId,
          paymentMethod: 'money',
          items,
          address: 'Consumo no local',
          customerPhone: '',
          customerName: table?.name || '',
        });
        setTableOrders((prev) => ({ ...prev, [selectedTableId]: [...(prev[selectedTableId] || []), newOrder] }));
        notify('Novo pedido criado na mesa. Itens adicionados.', 'success');
      }
      setCart([]);
    } catch (e) {
      notify(e?.message || 'Erro ao adicionar itens', 'error');
    } finally {
      setSending(false);
    }
  };

  const confirmOrder = async () => {
    const pendingOrder = ordersArray.find((o) => o.status === 'pending');
    if (!pendingOrder?.id || !selectedTableId) return;
    setSending(true);
    try {
      const updated = await ordersApi.updateStatus(pendingOrder.id, 'confirmed');
      const nextOrders = ordersArray.map((o) => (o.id === updated.id ? updated : o));
      setTableOrders((prev) => ({ ...prev, [selectedTableId]: nextOrders }));
      notify('Pedido enviado para a cozinha', 'success');
    } catch (e) {
      notify(e?.message || 'Erro ao enviar para a cozinha', 'error');
    } finally {
      setSending(false);
    }
  };

  const openPdvModal = () => {
    const orderId = selectedOrder?.id ?? null;
    const isSameOrder = pdvStateOrderIdRef.current === orderId;
    if (!isSameOrder) {
      pdvStateOrderIdRef.current = orderId;
      setPdvPaymentMethod('money');
      setPdvAmountReceived('');
      setPdvSplitCount(1);
      setPdvSplitByItems(false);
      setPdvNumPeopleItems(2);
      setPdvPersonPaymentMethod(['money', 'money']);
      setPdvPersonAmountReceived(['', '']);
      setPdvPersonConfirmed([false, false]);
      if (selectedOrder?.items?.length) {
        setPdvItemPayer(selectedOrder.items.map(() => 0));
      } else {
        setPdvItemPayer([]);
      }
    }
    setPdvOpen(true);
  };

  const closeTable = async () => {
    if (!selectedTableId || ordersArray.length === 0) return;
    setSending(true);
    try {
      const closed = ordersArray.length > 1
        ? await ordersApi.closeTableAll(selectedTableId, { paymentMethod: pdvPaymentMethod })
        : await ordersApi.closeTable(selectedOrder.id, { paymentMethod: pdvPaymentMethod });
      setTableOrders((prev) => ({ ...prev, [selectedTableId]: [] }));
      setPdvOpen(false);
      pdvStateOrderIdRef.current = null;
      const total = Number(closed.total) || Number(selectedOrder.total) || 0;
      const amountReceived = pdvPaymentMethod === 'money' && pdvAmountReceived ? parseFloat(String(pdvAmountReceived).replace(',', '.')) : null;
      const splitCount = !pdvSplitByItems && pdvSplitCount > 1 ? pdvSplitCount : null;
      const splitByItems = pdvSplitByItems && pdvItemPayer.length === (selectedOrder.items?.length ?? 0) ? {
        itemPayers: pdvItemPayer,
        numPeople: pdvNumPeopleItems,
        paymentMethods: pdvPersonPaymentMethod.slice(0, pdvNumPeopleItems).map((pm) => (['money', 'card', 'pix'].includes(pm) ? pm : 'money')),
        amountReceivedPerPerson: pdvPersonPaymentMethod.slice(0, pdvNumPeopleItems).map((pm, i) => {
          if (pm !== 'money') return null;
          const raw = pdvPersonAmountReceived[i];
          if (!raw) return null;
          const n = parseFloat(String(raw).replace(',', '.'));
          return Number.isNaN(n) ? null : n;
        }),
      } : undefined;
      printRecibo(closed, {
        paymentMethod: pdvPaymentMethod,
        amountReceived: amountReceived && !Number.isNaN(amountReceived) ? amountReceived : undefined,
        splitCount: splitCount ?? undefined,
        splitByItems,
      });
      notify('Conta fechada. Recibo enviado para impressão.', 'success');
    } catch (e) {
      notify(e?.message || 'Erro ao fechar conta', 'error');
    } finally {
      setSending(false);
    }
  };

  const doCreateOrder = async () => {
    if (!selectedTableId || !cart.length) return;
    setSending(true);
    try {
      const table = tables.find((t) => t.id === selectedTableId);
      const items = cart.map(buildItemPayload);
      const order = await ordersApi.createTableOrder({
        tableId: selectedTableId,
        paymentMethod: 'money',
        items,
        address: 'Consumo no local',
        customerPhone: '',
        customerName: table?.name || '',
      });
      setTableOrders((prev) => ({ ...prev, [selectedTableId]: [...(prev[selectedTableId] || []), order] }));
      setCart([]);
      notify('Pedido criado para a mesa', 'success');
    } catch (e) {
      notify(e?.message || 'Erro ao criar pedido', 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Mesas</h1>
        <p className="page-desc">Clique em uma mesa para abrir ou adicionar pedido.</p>
      </header>
      <div className="mesas-grid">
        {tables.map((t) => {
          const orders = tableOrders[t.id];
          const orderList = Array.isArray(orders) ? orders : [];
          const hasOrder = orderList.length > 0;
          const status = getTableStatus(orderList);
          const totalMesa = orderList.reduce((s, o) => s + Number(o.total || 0), 0);
          const StatusIcon = status === 'livre' ? IconMesa : status === 'ocioso' ? IconOcioso : IconConsumindo;
          const statusLabel = status === 'livre' ? 'Livre' : status === 'ocioso' ? 'Ocioso' : 'Consumindo';
          return (
            <button
              key={t.id}
              type="button"
              className={`mesas-card mesas-card--${status} ${selectedTableId === t.id ? 'mesas-card--selected' : ''}`}
              onClick={() => setSelectedTableId(t.id)}
            >
              <StatusIcon className="mesas-card__icon" />
              <span className="mesas-card__name">{t.name}</span>
              <span className={`mesas-card__status mesas-card__status--${status}`}>{statusLabel}</span>
              {hasOrder ? (
                <span className="mesas-card__info">
                  {orderList.length > 1 ? `${orderList.length} pedidos · ` : `#${orderList[0].id?.slice(0, 8)} · `}R$ {totalMesa.toFixed(2)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {tables.length === 0 && <p className="muted-text">Cadastre mesas em Mesas (menu Cardápio).</p>}

      {selectedTableId && (
        <div className="card mesas-panel">
          <h2 className="section-title">{tables.find((t) => t.id === selectedTableId)?.name} — {selectedOrder ? 'Pedido em aberto' : 'Novo pedido'}</h2>

          {selectedOrder ? (
            <>
              <div className="mesas-order">
                <p className="mesas-order__meta">
                  {ordersArray.length > 1 ? `${ordersArray.length} pedidos · Total R$ ${(selectedOrder.total || 0).toFixed(2)}` : `#${selectedOrder.id?.slice(0, 8)} · ${selectedOrder.status === 'pending' ? 'Aguardando' : selectedOrder.status === 'confirmed' ? 'Na cozinha' : selectedOrder.status === 'preparing' ? 'Em preparo' : selectedOrder.status === 'ready' ? 'Pronto p/ mesa' : selectedOrder.status === 'out_for_delivery' ? 'Levando à mesa' : selectedOrder.status === 'served' ? 'Servido na mesa (aguardando pagamento)' : selectedOrder.status}`}
                </p>
                {(selectedOrder.items ?? []).length > 0 ? (
                  <div className="mesas-order__block">
                    <ul className="mesas-order__items">
                      {(selectedOrder.items ?? []).map((i, idx) => {
                        const printedCount = ordersArray[0]?.comandaPrintedItemsCount ?? 0;
                        const isNew = idx >= printedCount;
                        return (
                          <li key={i.id} className={isNew ? 'mesas-order__item--new' : ''}>
                            {isNew && <span className="mesas-order__item-badge" aria-hidden>Novo</span>}
                            {i.quantity}x {formatOrderItemName(i)} — R$ {i.total?.toFixed(2)}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <p className="muted-text">Nenhum item no pedido.</p>
                )}
                <p className="mesas-order__total">Total: R$ {selectedOrder.total?.toFixed(2)}</p>
              </div>
              <div className="mesas-actions">
                {ordersArray.some((o) => o.status === 'pending') && (
                  <button type="button" className="btn" onClick={confirmOrder} disabled={sending}>Enviar p/ cozinha</button>
                )}
                <button type="button" className="btn btn-primary" onClick={openPdvModal} disabled={sending}>Fechar conta (PDV)</button>
              </div>
              <p className="mesas-add-more-hint">A mesa pode pedir mais itens antes de fechar a conta. Use o cardápio abaixo para adicionar.</p>
            </>
          ) : null}

          <h3 className="section-title">{selectedOrder ? 'Adicionar mais itens ao pedido' : 'Cardápio — adicionar itens'}</h3>
          <div className="mesas-menu-filter">
            <input
              type="text"
              className="input mesas-menu-filter__input"
              placeholder="Buscar por nome..."
              value={menuFilter}
              onChange={(e) => setMenuFilter(e.target.value)}
              aria-label="Filtrar itens do cardápio"
            />
          </div>
          <div className="mesas-menu-grid">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                className="mesas-menu-card"
                onClick={() => (p.sizes?.length > 0 ? openPizzaModal(p) : addProductSimple(p))}
              >
                {p.imageUrl ? (
                  <div className="mesas-menu-card__image">
                    <img src={imageUrl(p.imageUrl)} alt={p.name} />
                  </div>
                ) : (
                  <div className="mesas-menu-card__placeholder">{p.category || 'Item'}</div>
                )}
                <div className="mesas-menu-card__body">
                  <strong className="mesas-menu-card__name">{p.name}</strong>
                  {p.description && <p className="mesas-menu-card__desc">{p.description}</p>}
                  <span className={`mesas-menu-card__price${p.sizes?.length > 0 ? ' mesas-menu-card__price--from' : ''}`}>
                    {p.sizes?.length > 0
                      ? `A partir R$ ${formatPrice(Math.min(...p.sizes.map((s) => s.price)))}`
                      : formatPrice(p.price)}
                  </span>
                  <span className="mesas-menu-card__cta">{p.sizes?.length > 0 ? 'Escolher' : 'Adicionar'}</span>
                </div>
              </button>
            ))}
            {filteredCombos.map((c) => (
              <button
                key={c.id}
                type="button"
                className="mesas-menu-card mesas-menu-card--combo"
                onClick={() => handleAddCombo(c)}
              >
                {c.imageUrl ? (
                  <div className="mesas-menu-card__image">
                    <img src={imageUrl(c.imageUrl)} alt={c.name} />
                  </div>
                ) : (
                  <div className="mesas-menu-card__placeholder">Combo</div>
                )}
                <div className="mesas-menu-card__body">
                  <strong className="mesas-menu-card__name">{c.name}</strong>
                  {c.description && <p className="mesas-menu-card__desc">{c.description}</p>}
                  <span className={`mesas-menu-card__price${c.priceMode === 'from_items' ? ' mesas-menu-card__price--from' : ''}`}>
                    {c.priceMode === 'from_items'
                      ? (isChoiceCombo(c) ? 'Conforme escolhas' : `A partir R$ ${formatPrice(getComboPrice(c))}`)
                      : formatPrice(c.price)}
                  </span>
                  <span className="mesas-menu-card__cta">{isChoiceCombo(c) ? 'Montar' : getCustomizableComboItems(c).length > 0 ? 'Escolher' : 'Adicionar'}</span>
                </div>
              </button>
            ))}
          </div>
          {cart.length > 0 && (
            <div className="mesas-cart">
              <strong>Carrinho:</strong>
              <ul>
                {cart.map((item, i) => (
                  <li key={i}>
                    {item.quantity}x {item.name}
                    {item.sizeName ? ` (${item.sizeName})` : ''}
                    {item.flavors?.length ? ` [${item.flavors.join(', ')}]` : ''}
                    {' — R$ '}{(item.unitPrice * (item.quantity ?? 1)).toFixed(2)}
                    <button type="button" className="btn btn-sm" onClick={() => removeFromCart(i)}>Remover</button>
                  </li>
                ))}
              </ul>
              {selectedOrder ? (
                <button type="button" className="btn btn-primary" onClick={addItemsToOrder} disabled={sending}>Adicionar ao pedido</button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={doCreateOrder} disabled={sending}>Criar pedido na mesa</button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Pizza (tamanho + sabores) */}
      {pizzaModal.open && pizzaModal.product && (
        <div className="modal-overlay" onClick={closePizzaModal} role="dialog" aria-modal="true">
          <div className="modal-content mesas-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{pizzaModal.product.name}</h3>
              <button type="button" className="modal-close" onClick={closePizzaModal} aria-label="Fechar">×</button>
            </div>
            <div className="modal-body">
              <p className="muted-text" style={{ marginBottom: '0.75rem' }}>Tamanho</p>
              <div className="pizza-sizes mesas-pizza-sizes">
                {(pizzaModal.product.sizes || []).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`btn ${selectedSize?.id === s.id ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setSelectedSize(s)}
                  >
                    {s.name} · {s.slices} pedaços · R$ {formatPrice(s.price)}
                  </button>
                ))}
              </div>
              {selectedSize && (selectedSize.maxFlavors ?? 0) > 0 && (
                <>
                  <p className="muted-text" style={{ margin: '1rem 0 0.5rem' }}>Sabores (até {selectedSize.maxFlavors})</p>
                  <div className="pizza-flavors mesas-flavors">
                    {flavorsList.map((f) => (
                      <label key={f.id} className="flavor-check">
                        <input
                          type="checkbox"
                          checked={selectedFlavors.includes(f.name)}
                          onChange={() => toggleFlavor(f.name)}
                          disabled={!selectedFlavors.includes(f.name) && selectedFlavors.length >= (selectedSize?.maxFlavors ?? 0)}
                        />
                        <span>{f.name}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline" onClick={closePizzaModal}>Cancelar</button>
              <button type="button" className="btn btn-primary" onClick={addPizzaToCart} disabled={!canAddPizza()}>Adicionar ao carrinho</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Combo fixo (tamanho/sabores por item) */}
      {comboModal.open && comboModal.combo && customizableItems.length > 0 && (
        <div className="modal-overlay" onClick={closeComboModal} role="dialog" aria-modal="true">
          <div className="modal-content mesas-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{comboModal.combo.name}</h3>
              <button type="button" className="modal-close" onClick={closeComboModal} aria-label="Fechar">×</button>
            </div>
            <div className="modal-body">
              <p className="muted-text" style={{ marginBottom: '0.5rem', fontWeight: 600 }}>Este combo inclui:</p>
              <ul style={{ margin: '0 0 1rem 1.25rem', padding: 0, fontSize: '0.9rem' }}>
                {customizableItems.map((ci) => (
                  <li key={ci.product?.id} style={{ marginBottom: '0.25rem' }}>{(ci.quantity || 1)}x {ci.product?.name ?? 'Item'} (escolha tamanho e sabores abaixo)</li>
                ))}
              </ul>
              {customizableItems.map((ci, idx) => (
                <div key={ci.product?.id || idx} className="combo-modal-item" style={{ marginBottom: '1rem' }}>
                  <p className="combo-modal-item__title" style={{ fontWeight: 600 }}>{ci.product?.name}</p>
                  <p className="muted-text" style={{ marginBottom: '0.5rem', fontSize: '0.9rem' }}>Tamanho</p>
                  <div className="pizza-sizes mesas-pizza-sizes">
                    {(ci.product?.sizes || []).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`btn btn-sm ${comboModalSelections[idx]?.size?.id === s.id ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => setComboSelectionSize(idx, s)}
                      >
                        {s.name} · {s.slices} pedaços · R$ {formatPrice(s.price)}
                      </button>
                    ))}
                  </div>
                  {comboModalSelections[idx]?.size && (comboModalSelections[idx].size.maxFlavors ?? 0) > 0 && (
                    <>
                      <p className="muted-text" style={{ margin: '0.75rem 0 0.35rem', fontSize: '0.9rem' }}>Sabores (até {comboModalSelections[idx].size.maxFlavors})</p>
                      <div className="pizza-flavors mesas-flavors">
                        {flavorsList.map((f) => (
                          <label key={f.id} className="flavor-check">
                            <input
                              type="checkbox"
                              checked={(comboModalSelections[idx]?.flavors || []).includes(f.name)}
                              onChange={() => toggleComboFlavor(idx, f.name)}
                              disabled={
                                !(comboModalSelections[idx]?.flavors || []).includes(f.name) &&
                                (comboModalSelections[idx]?.flavors?.length ?? 0) >= (comboModalSelections[idx]?.size?.maxFlavors ?? 0)
                              }
                            />
                            <span>{f.name}</span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline" onClick={closeComboModal}>Cancelar</button>
              <button type="button" className="btn btn-primary" onClick={addComboToCart} disabled={!canAddCombo()}>Adicionar ao carrinho</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Combo escolha (slots) */}
      {choiceComboModal.open && choiceComboModal.combo && (() => {
        const combo = choiceComboModal.combo;
        const slots = getUniqueChoiceSlots(combo);
        return (
          <div className="modal-overlay" onClick={closeChoiceComboModal} role="dialog" aria-modal="true">
            <div className="modal-content mesas-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>{combo.name}</h3>
                <button type="button" className="modal-close" onClick={closeChoiceComboModal} aria-label="Fechar">×</button>
              </div>
              <div className="modal-body">
                <p className="muted-text" style={{ marginBottom: '1rem' }}>Escolha os itens nos passos obrigatórios; os opcionais podem ficar em branco.</p>
                {slots.map((slot, idx) => {
                  const arr = choiceComboSelections[idx] || [];
                  const maxSel = Math.max(1, slot.maxSelections ?? 1);
                  const required = slot.required !== false;
                  const productsInSlot = productsForSlot(productsForComboList, slot.category);
                  return (
                    <div key={slot.id || idx} className="combo-modal-item" style={{ marginBottom: '1.25rem' }}>
                      <label className="combo-modal-item__title" style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600 }}>
                        {slot.label}
                        {!required && <span className="muted-text" style={{ fontWeight: 'normal', fontSize: '0.9rem' }}> (opcional)</span>}
                        {maxSel > 1 && <span className="muted-text" style={{ fontWeight: 'normal', fontSize: '0.9rem' }}> (até {maxSel})</span>}
                      </label>
                      {arr.map((sel, itemIdx) => (
                        <div key={itemIdx} style={{ marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--surface-hover)', borderRadius: 8 }}>
                          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', marginBottom: sel?.product?.sizes?.length ? '0.5rem' : 0 }}>
                            <select
                              className="input"
                              value={sel?.product?.id ?? ''}
                              onChange={(e) => {
                                const id = e.target.value;
                                const p = id ? productsInSlot.find((x) => x.id === id) : null;
                                setChoiceSlotProduct(idx, itemIdx, p || null);
                              }}
                              style={{ flex: 1 }}
                            >
                              <option value="">Selecione...</option>
                              {productsInSlot.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                  {p.sizes?.length ? ` · A partir R$ ${formatPrice(Math.min(...p.sizes.map((s) => s.price)))}` : ` · R$ ${formatPrice(p.price)}`}
                                </option>
                              ))}
                            </select>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => removeChoiceSlotSelection(idx, itemIdx)} aria-label="Remover">×</button>
                          </div>
                          {sel?.product?.sizes?.length > 0 && (
                            <>
                              <p className="muted-text" style={{ fontSize: '0.85rem', marginBottom: '0.35rem' }}>Tamanho</p>
                              <div className="pizza-sizes mesas-pizza-sizes">
                                {(sel.product.sizes || []).map((s) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    className={`btn btn-sm ${sel.size?.id === s.id ? 'btn-primary' : 'btn-outline'}`}
                                    onClick={() => setChoiceSlotSize(idx, itemIdx, s)}
                                  >
                                    {s.name} · R$ {formatPrice(s.price)}
                                  </button>
                                ))}
                              </div>
                              {sel.size && (sel.size.maxFlavors ?? 0) > 0 && (
                                <>
                                  <p className="muted-text" style={{ margin: '0.5rem 0 0.25rem', fontSize: '0.85rem' }}>Sabores (até {sel.size.maxFlavors})</p>
                                  <div className="pizza-flavors mesas-flavors">
                                    {flavorsList.map((f) => (
                                      <label key={f.id} className="flavor-check">
                                        <input
                                          type="checkbox"
                                          checked={(sel.flavors || []).includes(f.name)}
                                          onChange={() => toggleChoiceSlotFlavor(idx, itemIdx, f.name)}
                                          disabled={
                                            !(sel.flavors || []).includes(f.name) &&
                                            (sel.flavors?.length ?? 0) >= (sel.size?.maxFlavors ?? 0)
                                          }
                                        />
                                        <span>{f.name}</span>
                                      </label>
                                    ))}
                                  </div>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                      {productsInSlot.length === 0 && arr.length === 0 && <p className="muted-text" style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>Nenhum produto nesta categoria.</p>}
                      {arr.length < maxSel && (
                        <select
                          className="input"
                          value=""
                          onChange={(e) => {
                            const id = e.target.value;
                            if (!id) return;
                            const p = productsInSlot.find((x) => x.id === id);
                            if (p) addChoiceSlotSelection(idx, p);
                            e.target.value = '';
                          }}
                          style={{ width: '100%', marginTop: arr.length ? '0.35rem' : 0 }}
                        >
                          <option value="">+ Adicionar outra escolha</option>
                          {productsInSlot.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                              {p.sizes?.length ? ` · A partir R$ ${formatPrice(Math.min(...p.sizes.map((s) => s.price)))}` : ` · R$ ${formatPrice(p.price)}`}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={closeChoiceComboModal}>Cancelar</button>
                <button type="button" className="btn btn-primary" onClick={addChoiceComboToCart} disabled={!canAddChoiceCombo()}>
                  Adicionar ao carrinho
                  {combo?.priceMode === 'from_items' && canAddChoiceCombo() && (
                    <span style={{ marginLeft: '0.5rem', fontWeight: 600 }}>· R$ {formatPrice(getChoiceComboPrice(combo, choiceComboSelections))}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal PDV — Fechar conta (forma de pagamento, troco, dividir) */}
      {pdvOpen && selectedOrder && selectedTableId && (
        <div className="modal-overlay" onClick={() => setPdvOpen(false)} role="dialog" aria-modal="true" aria-labelledby="pdv-title">
          <div className="modal-content mesas-modal pdv-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="pdv-title">Fechar conta — {tables.find((t) => t.id === selectedTableId)?.name}</h3>
              <button type="button" className="modal-close" onClick={() => setPdvOpen(false)} aria-label="Fechar">×</button>
            </div>
            <div className="modal-body">
              <div className="pdv-total">
                <span className="pdv-total__label">Total da conta</span>
                <span className="pdv-total__value">R$ {(selectedOrder.total ?? 0).toFixed(2)}</span>
              </div>
              {!pdvSplitByItems && pdvSplitCount <= 1 && (
                <>
                  <div className="pdv-payment">
                    <p className="pdv-payment__label">Forma de pagamento</p>
                    <div className="pdv-payment__options">
                      <button type="button" className={`btn ${pdvPaymentMethod === 'money' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setPdvPaymentMethod('money')}>Dinheiro</button>
                      <button type="button" className={`btn ${pdvPaymentMethod === 'card' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setPdvPaymentMethod('card')}>Cartão</button>
                      <button type="button" className={`btn ${pdvPaymentMethod === 'pix' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setPdvPaymentMethod('pix')}>PIX</button>
                    </div>
                  </div>
                  {pdvPaymentMethod === 'money' && (
                    <div className="pdv-troco">
                      <label className="pdv-troco__label">Valor recebido</label>
                      <input
                        type="text"
                        className="input pdv-troco__input"
                        placeholder="0,00"
                        value={pdvAmountReceived}
                        onChange={(e) => setPdvAmountReceived(e.target.value)}
                        inputMode="decimal"
                      />
                      {(() => {
                        const total = Number(selectedOrder.total) || 0;
                        const received = parseFloat(String(pdvAmountReceived).replace(',', '.')) || 0;
                        const troco = received >= total ? received - total : null;
                        return troco != null && !Number.isNaN(troco) ? (
                          <p className="pdv-troco__result">Troco: R$ {troco.toFixed(2)}</p>
                        ) : null;
                      })()}
                    </div>
                  )}
                </>
              )}
              <div className="pdv-split">
                <label className="pdv-split__label">Dividir conta</label>
                <label className="pdv-split-by-items-toggle">
                  <input
                    type="checkbox"
                    checked={pdvSplitByItems}
                    onChange={(e) => {
                      setPdvSplitByItems(e.target.checked);
                      if (e.target.checked && selectedOrder?.items?.length && pdvItemPayer.length !== selectedOrder.items.length) {
                        setPdvItemPayer(selectedOrder.items.map(() => 0));
                      }
                    }}
                  />
                  <span>Cada um paga seus itens</span>
                </label>
                {!pdvSplitByItems && (
                  <>
                    <div className="pdv-split__row">
                      <input
                        type="number"
                        className="input pdv-split__input"
                        min={1}
                        max={99}
                        value={pdvSplitCount}
                        onChange={(e) => {
                          const n = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1));
                          setPdvSplitCount(n);
                          if (n > 1) {
                            setPdvPersonPaymentMethod((prev) => {
                              const next = prev.slice(0, n);
                              while (next.length < n) next.push('money');
                              return next;
                            });
                            setPdvPersonAmountReceived((prev) => {
                              const next = prev.slice(0, n);
                              while (next.length < n) next.push('');
                              return next;
                            });
                            setPdvPersonConfirmed((prev) => {
                              const next = prev.slice(0, n);
                              while (next.length < n) next.push(false);
                              return next;
                            });
                          }
                        }}
                      />
                      <span className="pdv-split__text">pessoa(s) — valor igual</span>
                    </div>
                    {pdvSplitCount > 1 && (
                      <>
                        <p className="pdv-split__each">Cada um paga: R$ {((Number(selectedOrder.total) || 0) / pdvSplitCount).toFixed(2)}</p>
                        <div className="pdv-by-person-summary" style={{ marginTop: 'var(--space-3)' }}>
                          <p className="pdv-by-person-summary__title">Cada pessoa confirma e imprime seu recibo:</p>
                          {Array.from({ length: pdvSplitCount }, (_, personIdx) => {
                            const totalPerPerson = (Number(selectedOrder.total) || 0) / pdvSplitCount;
                            const isConfirmed = pdvPersonConfirmed[personIdx] === true;
                            return (
                              <div key={personIdx} className={`pdv-person-block ${isConfirmed ? 'pdv-person-block--confirmed' : ''}`}>
                                <strong className="pdv-person-block__title">Pessoa {personIdx + 1}: R$ {totalPerPerson.toFixed(2)}</strong>
                                <div className="pdv-person-block__payment">
                                  <span className="pdv-person-block__payment-label">Forma de pagamento:</span>
                                  <div className="pdv-person-block__payment-options">
                                    {['money', 'card', 'pix'].map((pm) => (
                                      <button
                                        key={pm}
                                        type="button"
                                        className={`btn btn-sm ${(pdvPersonPaymentMethod[personIdx] ?? 'money') === pm ? 'btn-primary' : 'btn-outline'}`}
                                        disabled={isConfirmed}
                                        onClick={() => setPdvPersonPaymentMethod((prev) => {
                                          const next = [...prev];
                                          next[personIdx] = pm;
                                          return next;
                                        })}
                                      >
                                        {pm === 'money' ? 'Dinheiro' : pm === 'card' ? 'Cartão' : 'PIX'}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                {(pdvPersonPaymentMethod[personIdx] ?? 'money') === 'money' && (
                                  <div className="pdv-person-block__troco">
                                    <label className="pdv-person-block__troco-label">Valor recebido (Pessoa {personIdx + 1})</label>
                                    <input
                                      type="text"
                                      className="input pdv-person-block__troco-input"
                                      placeholder="0,00"
                                      value={pdvPersonAmountReceived[personIdx] ?? ''}
                                      onChange={(e) => setPdvPersonAmountReceived((prev) => {
                                        const next = [...prev];
                                        next[personIdx] = e.target.value;
                                        return next;
                                      })}
                                      inputMode="decimal"
                                      disabled={isConfirmed}
                                    />
                                    {(() => {
                                      const received = parseFloat(String(pdvPersonAmountReceived[personIdx] ?? '').replace(',', '.')) || 0;
                                      const troco = received >= totalPerPerson ? received - totalPerPerson : null;
                                      return troco != null && !Number.isNaN(troco) ? (
                                        <p className="pdv-person-block__troco-result">Troco: R$ {troco.toFixed(2)}</p>
                                      ) : null;
                                    })()}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  className={`btn btn-sm pdv-person-block__btn-print ${isConfirmed ? 'pdv-person-block__btn-print--confirmed' : 'btn-primary'}`}
                                  disabled={isConfirmed}
                                  onClick={() => {
                                    const paymentMethod = pdvPersonPaymentMethod[personIdx] ?? 'money';
                                    const raw = pdvPersonAmountReceived[personIdx];
                                    const amountReceived = paymentMethod === 'money' && raw ? parseFloat(String(raw).replace(',', '.')) : null;
                                    printReciboPessoaEqual(selectedOrder, personIdx, totalPerPerson, {
                                      paymentMethod,
                                      amountReceived: amountReceived != null && !Number.isNaN(amountReceived) ? amountReceived : undefined,
                                    });
                                    const nextConfirmed = [...pdvPersonConfirmed];
                                    while (nextConfirmed.length < pdvSplitCount) nextConfirmed.push(false);
                                    nextConfirmed[personIdx] = true;
                                    setPdvPersonConfirmed(nextConfirmed);
                                    notify(`Pessoa ${personIdx + 1} confirmada. Recibo enviado para impressão.`, 'success');
                                    const allConfirmed = nextConfirmed.length >= pdvSplitCount && nextConfirmed.slice(0, pdvSplitCount).every(Boolean);
                                    if (allConfirmed) {
                                      closeTable();
                                    }
                                  }}
                                >
                                  {isConfirmed ? 'Pago ✓' : 'Confirmar pagamento e imprimir'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </>
                )}
                {pdvSplitByItems && selectedOrder?.items?.length > 0 && (
                  <div className="pdv-split-by-items">
                    <div className="pdv-split__row" style={{ marginBottom: '0.5rem' }}>
                      <input
                        type="number"
                        className="input pdv-split__input"
                        min={2}
                        max={10}
                        value={pdvNumPeopleItems}
                        onChange={(e) => {
                          const n = Math.max(2, Math.min(10, parseInt(e.target.value, 10) || 2));
                          setPdvNumPeopleItems(n);
                          setPdvItemPayer((prev) => prev.map((p) => Math.min(p, n - 1)));
                          setPdvPersonPaymentMethod((prev) => {
                            const next = prev.slice(0, n);
                            while (next.length < n) next.push('money');
                            return next;
                          });
                          setPdvPersonAmountReceived((prev) => {
                            const next = prev.slice(0, n);
                            while (next.length < n) next.push('');
                            return next;
                          });
                          setPdvPersonConfirmed((prev) => {
                            const next = prev.slice(0, n);
                            while (next.length < n) next.push(false);
                            return next;
                          });
                        }}
                      />
                      <span className="pdv-split__text">pessoas</span>
                    </div>
                    <p className="pdv-item-list-hint">Atribua cada item à pessoa que vai pagar:</p>
                    <div className="pdv-item-list">
                      {(selectedOrder.items || []).map((item, idx) => (
                        <div key={item.id} className="pdv-item-row">
                          <span className="pdv-item-row__desc" title={`${item.quantity}x ${formatOrderItemName(item)} — R$ ${item.total?.toFixed(2)}`}>
                            {item.quantity}x {formatOrderItemName(item)} — R$ {item.total?.toFixed(2)}
                          </span>
                          <label className="pdv-item-row__label">Quem paga?</label>
                          <select
                            className="input pdv-item-row__who"
                            value={pdvItemPayer[idx] ?? 0}
                            onChange={(e) => {
                              const v = parseInt(e.target.value, 10);
                              setPdvItemPayer((prev) => {
                                const next = [...prev];
                                next[idx] = v;
                                return next;
                              });
                            }}
                            aria-label={`Quem paga: ${item.quantity}x ${formatOrderItemName(item)}`}
                          >
                            {Array.from({ length: pdvNumPeopleItems }, (_, i) => (
                              <option key={i} value={i}>Pessoa {i + 1}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="pdv-by-person-summary">
                      <p className="pdv-by-person-summary__title">Resumo — o que cada um paga:</p>
                      {Array.from({ length: pdvNumPeopleItems }, (_, personIdx) => {
                        const personItems = (selectedOrder.items || []).filter((_, i) => (pdvItemPayer[i] ?? 0) === personIdx);
                        const totalPerson = personItems.reduce((sum, item) => sum + (item.total || 0), 0);
                        const isConfirmed = pdvPersonConfirmed[personIdx] === true;
                        return (
                          <div key={personIdx} className={`pdv-person-block ${isConfirmed ? 'pdv-person-block--confirmed' : ''}`}>
                            <strong className="pdv-person-block__title">Pessoa {personIdx + 1}: R$ {totalPerson.toFixed(2)}</strong>
                            <div className="pdv-person-block__payment">
                              <span className="pdv-person-block__payment-label">Forma de pagamento:</span>
                              <div className="pdv-person-block__payment-options">
                                {['money', 'card', 'pix'].map((pm) => (
                                  <button
                                    key={pm}
                                    type="button"
                                    className={`btn btn-sm ${(pdvPersonPaymentMethod[personIdx] ?? 'money') === pm ? 'btn-primary' : 'btn-outline'}`}
                                    disabled={isConfirmed}
                                    onClick={() => setPdvPersonPaymentMethod((prev) => {
                                      const next = [...prev];
                                      next[personIdx] = pm;
                                      return next;
                                    })}
                                  >
                                    {pm === 'money' ? 'Dinheiro' : pm === 'card' ? 'Cartão' : 'PIX'}
                                  </button>
                                ))}
                              </div>
                            </div>
                            {(pdvPersonPaymentMethod[personIdx] ?? 'money') === 'money' && personItems.length > 0 && (
                              <div className="pdv-person-block__troco">
                                <label className="pdv-person-block__troco-label">Valor recebido (Pessoa {personIdx + 1})</label>
                                <input
                                  type="text"
                                  className="input pdv-person-block__troco-input"
                                  placeholder="0,00"
                                  value={pdvPersonAmountReceived[personIdx] ?? ''}
                                  onChange={(e) => setPdvPersonAmountReceived((prev) => {
                                    const next = [...prev];
                                    next[personIdx] = e.target.value;
                                    return next;
                                  })}
                                  inputMode="decimal"
                                  disabled={isConfirmed}
                                />
                                {(() => {
                                  const received = parseFloat(String(pdvPersonAmountReceived[personIdx] ?? '').replace(',', '.')) || 0;
                                  const troco = received >= totalPerson ? received - totalPerson : null;
                                  return troco != null && !Number.isNaN(troco) ? (
                                    <p className="pdv-person-block__troco-result">Troco: R$ {troco.toFixed(2)}</p>
                                  ) : null;
                                })()}
                              </div>
                            )}
                            <ul className="pdv-person-block__items">
                              {personItems.length === 0 ? (
                                <li className="pdv-person-block__empty">Nenhum item</li>
                              ) : (
                                personItems.map((item) => (
                                  <li key={item.id}>
                                    {item.quantity}x {formatOrderItemName(item)} — R$ {item.total?.toFixed(2)}
                                  </li>
                                ))
                              )}
                            </ul>
                            {personItems.length > 0 && (
                              <button
                                type="button"
                                className={`btn btn-sm pdv-person-block__btn-print ${isConfirmed ? 'pdv-person-block__btn-print--confirmed' : 'btn-primary'}`}
                                disabled={isConfirmed}
                                onClick={() => {
                                  const splitByItems = {
                                    itemPayers: pdvItemPayer,
                                    numPeople: pdvNumPeopleItems,
                                    paymentMethods: pdvPersonPaymentMethod.slice(0, pdvNumPeopleItems).map((pm) => (['money', 'card', 'pix'].includes(pm) ? pm : 'money')),
                                    amountReceivedPerPerson: pdvPersonPaymentMethod.slice(0, pdvNumPeopleItems).map((pm, i) => {
                                      if (pm !== 'money') return null;
                                      const raw = pdvPersonAmountReceived[i];
                                      if (!raw) return null;
                                      const n = parseFloat(String(raw).replace(',', '.'));
                                      return Number.isNaN(n) ? null : n;
                                    }),
                                  };
                                  printReciboPessoa(selectedOrder, personIdx, splitByItems);
                                  const nextConfirmed = [...pdvPersonConfirmed];
                                  nextConfirmed[personIdx] = true;
                                  setPdvPersonConfirmed(nextConfirmed);
                                  notify(`Pessoa ${personIdx + 1} confirmada. Recibo enviado para impressão.`, 'success');
                                  const indicesWithItems = Array.from({ length: pdvNumPeopleItems }, (_, i) => {
                                    const items = (selectedOrder.items || []).filter((_, j) => (pdvItemPayer[j] ?? 0) === i);
                                    return items.reduce((s, it) => s + (it.total || 0), 0) > 0 ? i : -1;
                                  }).filter((i) => i >= 0);
                                  const allConfirmed = indicesWithItems.every((i) => nextConfirmed[i]);
                                  if (allConfirmed) {
                                    closeTable();
                                  }
                                }}
                              >
                                {isConfirmed ? 'Pago ✓' : 'Confirmar pagamento e imprimir'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline" onClick={() => setPdvOpen(false)}>Cancelar</button>
              {!pdvSplitByItems && pdvSplitCount <= 1 && (
                <button type="button" className="btn btn-primary" onClick={closeTable} disabled={sending}>
                  {sending ? 'Fechando...' : 'Fechar conta e imprimir'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}