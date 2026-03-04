import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { products, combos, promotions, flavors, imageUrl } from '../api';
import { useCart } from '../context/CartContext';

function formatPrice(value) {
  return Number(value).toFixed(2).replace('.', ',');
}

const CATEGORY_LABELS = {
  pizza: 'Pizzas',
  bebida: 'Bebidas',
  outro: 'Outros',
};

function getCategoryLabel(category) {
  if (!category) return 'Outros';
  const key = category.toLowerCase().trim();
  return CATEGORY_LABELS[key] || category;
}

/** Itens do combo que têm produto com tamanhos (pizza) - precisam de escolha */
function getCustomizableComboItems(combo) {
  return (combo?.items || []).filter((ci) => ci.product?.sizes?.length > 0);
}

/**
 * Preço do combo: fixo ou soma dos itens.
 * comboCustomization: array de { productId, sizeId } (quando abriu o modal e escolheu tamanhos).
 */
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
      const custom = Array.isArray(comboCustomization)
        ? comboCustomization.find((x) => x.productId === p.id)
        : null;
      const size = custom?.sizeId && p.sizes.find((s) => s.id === custom.sizeId);
      unit = size ? size.price : Math.min(...p.sizes.map((s) => s.price));
    } else {
      unit = Number(p?.price) || 0;
    }
    total += unit * qty;
  }
  return total;
}

/** Combo tipo "escolha" (estilo iFood)? */
function isChoiceCombo(combo) {
  return combo?.comboType === 'choice';
}

/** Preço do combo escolha: fixo ou soma dos itens. selections = array de arrays (por slot) de { product, size?, flavors? } */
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

/** Produtos da lista que pertencem à categoria do slot (sem duplicar por id) */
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

/** Slots do combo sem duplicatas (por id ou por sortOrder+label+category) */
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

export default function Menu() {
  const [productsList, setProductsList] = useState([]);
  const [productsForComboList, setProductsForComboList] = useState([]); // inclui exclusivos para combo (combo escolha)
  const [combosList, setCombosList] = useState([]);
  const [promosList, setPromosList] = useState([]);
  const [flavorsList, setFlavorsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pizzaModal, setPizzaModal] = useState({ open: false, product: null });
  const [selectedSize, setSelectedSize] = useState(null);
  const [selectedFlavors, setSelectedFlavors] = useState([]);
  const [comboModal, setComboModal] = useState({ open: false, combo: null });
  const [comboModalSelections, setComboModalSelections] = useState([]); // [{ size, flavors }] por item customizável
  const [choiceComboModal, setChoiceComboModal] = useState({ open: false, combo: null });
  const [choiceComboSelections, setChoiceComboSelections] = useState([]); // [{ product, size?, flavors? }] por slot
  const { addItem, itemCount, subtotal } = useCart();

  useEffect(() => {
    Promise.all([
      products.list(),
      products.listForCombo(),
      combos.list(),
      promotions.list(),
      flavors.list(),
    ])
      .then(([p, pCombo, c, pr, f]) => {
        setProductsList(Array.isArray(p) ? p : []);
        setProductsForComboList(Array.isArray(pCombo) ? pCombo : []);
        setCombosList(Array.isArray(c) ? c : []);
        setPromosList(Array.isArray(pr) ? pr : []);
        setFlavorsList(Array.isArray(f) ? f : []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const productsByCategory = useMemo(() => {
    const map = new Map();
    for (const p of productsList) {
      const key = (p.category || 'outro').toLowerCase().trim();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    }
    return map;
  }, [productsList]);

  const handleAddProduct = (p, flavorList = null) => {
    addItem({
      productId: p.id,
      name: p.name,
      unitPrice: p.price,
      flavors: flavorList || undefined,
    });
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

  const addPizzaToCart = () => {
    if (!pizzaModal.product || !selectedSize) return;
    const flavorNames = selectedFlavors.length ? selectedFlavors : undefined;
    addItem({
      productId: pizzaModal.product.id,
      name: pizzaModal.product.name,
      sizeId: selectedSize.id,
      sizeName: selectedSize.name,
      unitPrice: selectedSize.price,
      flavors: flavorNames,
    });
    closePizzaModal();
  };

  const canAddPizza = () => {
    if (!selectedSize) return false;
    const max = selectedSize.maxFlavors ?? 0;
    if (max === 0) return true;
    return selectedFlavors.length >= 1 && selectedFlavors.length <= max;
  };

  const customizableItems = comboModal.combo ? getCustomizableComboItems(comboModal.combo) : [];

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
    const item = customizableItems[index];
    const size = comboModalSelections[index]?.size;
    const max = size?.maxFlavors ?? 0;
    setComboModalSelections((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s;
        const next = s.flavors.includes(flavorName)
          ? s.flavors.filter((x) => x !== flavorName)
          : s.flavors.length < max
            ? [...s.flavors, flavorName]
            : s.flavors;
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
    addItem({
      comboId: combo.id,
      name: combo.name,
      unitPrice,
      quantity: 1,
      ...(customization?.length && { comboCustomization: customization }),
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
    addItem({
      comboId: c.id,
      name: c.name,
      unitPrice,
      quantity: 1,
    });
  };

  const closeChoiceComboModal = () => {
    setChoiceComboModal({ open: false, combo: null });
    setChoiceComboSelections([]);
  };

  const addChoiceSlotSelection = (slotIndex, product) => {
    setChoiceComboSelections((prev) => {
      const next = prev.map((arr, i) => (i === slotIndex ? [...arr, { product, size: null, flavors: [] }] : arr));
      return next;
    });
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
          : s.flavors.length < max
            ? [...s.flavors, flavorName]
            : s.flavors;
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
    addItem({
      comboId: combo.id,
      name: combo.name,
      unitPrice,
      quantity: 1,
      comboCustomization: customization,
    });
    closeChoiceComboModal();
  };

  if (loading) return <p style={{ textAlign: 'center', color: 'var(--muted)' }}>Carregando...</p>;
  if (error) return <p style={{ color: '#e74c3c' }}>Erro: {error}</p>;

  return (
    <div className="menu-page">
      <h1 className="page-title">Cardápio</h1>
      <p className="muted-text" style={{ marginBottom: '1.25rem' }}>Escolha itens e adicione ao carrinho</p>

      {promosList.length > 0 && (
        <section className="menu-section">
          <h2 className="menu-section__title">Promoções</h2>
          <div className="menu-grid">
            {promosList.map((pr) => (
              <div key={pr.id} className="menu-card menu-card--promo">
                <strong>{pr.name}</strong>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem', color: 'var(--muted)' }}>
                  {pr.description}
                </p>
                <span style={{ fontSize: '0.85rem' }}>
                  {pr.discountType === 'percent'
                    ? `${pr.discountValue}% off`
                    : `R$ ${pr.discountValue} off`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {combosList.length > 0 && (
        <section className="menu-section">
          <h2 className="menu-section__title">Combos</h2>
          <div className="menu-grid">
            {combosList.map((c) => (
              <div key={c.id} className="menu-card">
                {c.imageUrl ? (
                  <div className="menu-card__image">
                    <img src={imageUrl(c.imageUrl)} alt={c.name} />
                  </div>
                ) : (
                  <div className="menu-card__placeholder">Combo</div>
                )}
                <div className="menu-card__body">
                  <strong>{c.name}</strong>
                  {c.description && (
                    <p className="menu-card__desc">{c.description}</p>
                  )}
                  {(c.comboType === 'choice' && c.choiceSlots?.length > 0) && (
                    <p className="menu-card__combo-items" title="Passos do combo">
                      {(c.choiceSlots || []).map((s) => s.label).join(' · ')}
                    </p>
                  )}
                  {(c.items?.length > 0 && !isChoiceCombo(c)) && (
                    <p className="menu-card__combo-items" title="Itens do combo">
                      {(c.items || []).map((ci) => `${ci.quantity || 1}x ${ci.product?.name ?? 'Item'}`).join(' · ')}
                    </p>
                  )}
                  <span className="menu-card__price">
                    {c.priceMode === 'from_items'
                      ? (isChoiceCombo(c) ? 'Conforme suas escolhas' : `A partir de R$ ${formatPrice(getComboPrice(c))}`)
                      : `R$ ${formatPrice(c.price)}`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-pill"
                    onClick={() => handleAddCombo(c)}
                  >
                    {isChoiceCombo(c) ? 'Montar' : getCustomizableComboItems(c).length > 0 ? 'Escolher' : 'Adicionar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {[...productsByCategory.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([categoryKey, items]) => (
          <section key={categoryKey} className="menu-section">
            <h2 className="menu-section__title">{getCategoryLabel(items[0]?.category)}</h2>
            <div className="menu-grid">
              {items.map((p) => (
                <div key={p.id} className="menu-card">
                  {p.imageUrl ? (
                    <div className="menu-card__image">
                      <img src={imageUrl(p.imageUrl)} alt={p.name} />
                    </div>
                  ) : (
                    <div className="menu-card__placeholder">{getCategoryLabel(p.category)}</div>
                  )}
                  <div className="menu-card__body">
                    <strong>{p.name}</strong>
                    {p.description && <p className="menu-card__desc">{p.description}</p>}
                    <span className={`menu-card__price${p.sizes?.length > 0 ? ' menu-card__price--from' : ''}`}>
                      {p.sizes?.length > 0
                        ? <>A partir R$ {formatPrice(Math.min(...p.sizes.map((s) => s.price)))}</>
                        : formatPrice(p.price)}
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-pill"
                      onClick={() => (p.sizes?.length > 0 ? openPizzaModal(p) : handleAddProduct(p))}
                    >
                      {p.sizes?.length > 0 ? 'Escolher' : 'Adicionar'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}

      {pizzaModal.open && pizzaModal.product && (
        <div className="modal-overlay" onClick={closePizzaModal} role="dialog" aria-modal="true">
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{pizzaModal.product.name}</h3>
              <button type="button" className="modal-close" onClick={closePizzaModal} aria-label="Fechar">
                ×
              </button>
            </div>
            <div className="modal-body">
              <p className="muted-text" style={{ marginBottom: '0.75rem' }}>Tamanho</p>
              <div className="pizza-sizes">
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
                  <p className="muted-text" style={{ margin: '1rem 0 0.5rem' }}>
                    Sabores (até {selectedSize.maxFlavors})
                  </p>
                  <div className="pizza-flavors">
                    {flavorsList.map((f) => (
                      <label key={f.id} className="flavor-check">
                        <input
                          type="checkbox"
                          checked={selectedFlavors.includes(f.name)}
                          onChange={() => toggleFlavor(f.name)}
                          disabled={
                            !selectedFlavors.includes(f.name) &&
                            selectedFlavors.length >= (selectedSize?.maxFlavors ?? 0)
                          }
                        />
                        <span>{f.name}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline" onClick={closePizzaModal}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={addPizzaToCart}
                disabled={!canAddPizza()}
              >
                Adicionar ao carrinho
              </button>
            </div>
          </div>
        </div>
      )}

      {choiceComboModal.open && choiceComboModal.combo && (() => {
        const combo = choiceComboModal.combo;
        const slots = getUniqueChoiceSlots(combo);
        return (
          <div className="modal-overlay" onClick={closeChoiceComboModal} role="dialog" aria-modal="true">
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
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
                  const products = productsForSlot(productsForComboList, slot.category);
                  return (
                    <div key={slot.id || idx} className="combo-modal-item" style={{ marginBottom: '1.25rem' }}>
                      <label className="combo-modal-item__title" style={{ display: 'block', marginBottom: '0.35rem' }}>
                        {slot.label}
                        {!required && <span className="muted-text" style={{ fontWeight: 'normal', fontSize: '0.9rem' }}> (opcional)</span>}
                        {maxSel > 1 && <span className="muted-text" style={{ fontWeight: 'normal', fontSize: '0.9rem' }}> (até {maxSel})</span>}
                      </label>
                      {arr.map((sel, itemIdx) => (
                        <div key={itemIdx} style={{ marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--surface, #f5f5f5)', borderRadius: 8 }}>
                          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', marginBottom: sel?.product?.sizes?.length ? '0.5rem' : 0 }}>
                            <select
                              className="input"
                              value={sel?.product?.id ?? ''}
                              onChange={(e) => {
                                const id = e.target.value;
                                const p = id ? products.find((x) => x.id === id) : null;
                                setChoiceSlotProduct(idx, itemIdx, p || null);
                              }}
                              style={{ flex: 1 }}
                            >
                              <option value="">Selecione...</option>
                              {products.map((p) => (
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
                              <div className="pizza-sizes">
                                {(sel.product.sizes || []).map((s) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    className={`btn ${sel.size?.id === s.id ? 'btn-primary' : 'btn-outline'}`}
                                    onClick={() => setChoiceSlotSize(idx, itemIdx, s)}
                                  >
                                    {s.name} · R$ {formatPrice(s.price)}
                                  </button>
                                ))}
                              </div>
                              {sel.size && (sel.size.maxFlavors ?? 0) > 0 && (
                                <>
                                  <p className="muted-text" style={{ margin: '0.5rem 0 0.25rem', fontSize: '0.85rem' }}>Sabores (até {sel.size.maxFlavors})</p>
                                  <div className="pizza-flavors">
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
                      {products.length === 0 && arr.length === 0 && <p className="muted-text" style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>Nenhum produto nesta categoria.</p>}
                      {arr.length < maxSel && (
                        <select
                          className="input"
                          value=""
                          onChange={(e) => {
                            const id = e.target.value;
                            if (!id) return;
                            const p = products.find((x) => x.id === id);
                            if (p) addChoiceSlotSelection(idx, p);
                            e.target.value = '';
                          }}
                          style={{ width: '100%', marginTop: arr.length ? '0.35rem' : 0 }}
                        >
                          <option value="">+ Adicionar outra escolha</option>
                          {products.map((p) => (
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
                  {choiceComboModal.combo?.priceMode === 'from_items' && canAddChoiceCombo() && (
                    <span style={{ marginLeft: '0.5rem', fontWeight: 600 }}>
                      · R$ {formatPrice(getChoiceComboPrice(choiceComboModal.combo, choiceComboSelections))}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {comboModal.open && comboModal.combo && customizableItems.length > 0 && (() => {
        const allComboItems = comboModal.combo?.items || [];
        const nonCustomizableItems = allComboItems.filter((ci) => !ci.product?.sizes?.length);
        return (
        <div className="modal-overlay" onClick={closeComboModal} role="dialog" aria-modal="true">
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{comboModal.combo.name}</h3>
              <button type="button" className="modal-close" onClick={closeComboModal} aria-label="Fechar">
                ×
              </button>
            </div>
            <div className="modal-body">
              <p className="muted-text" style={{ marginBottom: '0.5rem', fontWeight: 600 }}>Este combo inclui:</p>
              <ul style={{ margin: '0 0 1rem 1.25rem', padding: 0, fontSize: '0.9rem', color: 'var(--text)' }}>
                {customizableItems.map((ci) => (
                  <li key={ci.product?.id || ci.productId} style={{ marginBottom: '0.25rem' }}>
                    {(ci.quantity || 1)}x {ci.product?.name ?? 'Item'} (escolha tamanho e sabores abaixo)
                  </li>
                ))}
                {nonCustomizableItems.map((ci) => (
                  <li key={ci.product?.id || ci.productId} style={{ marginBottom: '0.25rem' }}>
                    {(ci.quantity || 1)}x {ci.product?.name ?? 'Item'}
                  </li>
                ))}
              </ul>
              <p className="muted-text" style={{ marginBottom: '0.75rem', fontSize: '0.9rem' }}>
                Escolha tamanho e sabores das pizzas
              </p>
              {customizableItems.map((ci, idx) => (
                <div key={ci.product?.id || idx} className="combo-modal-item">
                  <p className="combo-modal-item__title">{ci.product?.name}</p>
                  <p className="muted-text" style={{ marginBottom: '0.5rem', fontSize: '0.9rem' }}>Tamanho</p>
                  <div className="pizza-sizes">
                    {(ci.product?.sizes || []).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`btn ${comboModalSelections[idx]?.size?.id === s.id ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => setComboSelectionSize(idx, s)}
                      >
                        {s.name} · {s.slices} pedaços · R$ {formatPrice(s.price)}
                      </button>
                    ))}
                  </div>
                  {comboModalSelections[idx]?.size && (comboModalSelections[idx].size.maxFlavors ?? 0) > 0 && (
                    <>
                      <p className="muted-text" style={{ margin: '0.75rem 0 0.35rem', fontSize: '0.9rem' }}>
                        Sabores (até {comboModalSelections[idx].size.maxFlavors})
                      </p>
                      <div className="pizza-flavors">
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
              <button type="button" className="btn btn-outline" onClick={closeComboModal}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={addComboToCart}
                disabled={!canAddCombo()}
              >
                Adicionar ao carrinho
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      <div className="menu-footer">
        <Link to="/carrinho" className="menu-footer__btn">
          <span className="menu-footer__count">{itemCount}</span>
          Ver carrinho · R$ {formatPrice(subtotal)}
        </Link>
      </div>
    </div>
  );
}
