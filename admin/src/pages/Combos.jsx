import { useEffect, useState, useMemo, useRef } from 'react';
import { combos as combosApi, products as productsApi, categories as categoriesApi, uploadImage, imageUrl } from '../api';

/** Preço mínimo de um produto (menor tamanho ou preço base) para preview */
function productMinPrice(p) {
  if (!p) return 0;
  if (p.sizes?.length) return Math.min(...p.sizes.map((s) => s.price));
  return Number(p.price) || 0;
}

/** Soma mínima dos itens do combo (preview quando priceMode = from_items) */
function comboItemsPreviewTotal(items, products) {
  let total = 0;
  for (const it of items || []) {
    const p = products.find((x) => x.id === it.productId);
    total += productMinPrice(p) * (Number(it.quantity) || 1);
  }
  return total;
}

/** Passos de escolha sem duplicatas (por id ou sortOrder+label+category) */
function getUniqueChoiceSlots(slots) {
  const raw = Array.isArray(slots) ? slots : [];
  const seen = new Set();
  return raw.filter((slot) => {
    const id = slot.id || `${slot.sortOrder ?? 0}-${slot.label}-${slot.category}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

const defaultForm = () => ({
  name: '',
  description: '',
  price: '',
  priceMode: 'fixed',
  comboType: 'fixed',
  imageUrl: '',
  items: [],
  choiceSlots: [],
});

export default function Combos() {
  const [list, setList] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(defaultForm());
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const fetchCombos = () => {
    combosApi.listAdmin().then(setList);
  };
  const fetchProducts = () => {
    productsApi.listAdmin().then(setProducts);
  };

  useEffect(() => {
    Promise.all([combosApi.listAdmin(), productsApi.listAdmin(), categoriesApi.list()]).then(([c, p, cats]) => {
      setList(c);
      setProducts(p);
      setCategories(cats || []);
    }).finally(() => setLoading(false));
  }, []);

  const addItem = () => {
    setForm((f) => ({ ...f, items: [...f.items, { productId: products[0]?.id || '', quantity: 1 }] }));
  };
  const updateItem = (idx, field, value) => {
    setForm((f) => ({
      ...f,
      items: f.items.map((it, i) => (i === idx ? { ...it, [field]: value } : it))
    }));
  };
  const removeItem = (idx) => {
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  };

  const addChoiceSlot = () => {
    setForm((f) => ({ ...f, choiceSlots: [...(f.choiceSlots || []), { label: '', category: categories[0]?.name ?? 'Outro', maxSelections: 1, required: true }] }));
  };
  const updateChoiceSlot = (idx, field, value) => {
    setForm((f) => ({
      ...f,
      choiceSlots: f.choiceSlots.map((s, i) => (i === idx ? { ...s, [field]: value } : s)),
    }));
  };
  const removeChoiceSlot = (idx) => {
    setForm((f) => ({ ...f, choiceSlots: f.choiceSlots.filter((_, i) => i !== idx) }));
  };

  const handleImageChange = async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setForm((f) => ({ ...f, imageUrl: url }));
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeImage = () => setForm((f) => ({ ...f, imageUrl: '' }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const isChoice = form.comboType === 'choice';
      const isFromItems = form.priceMode === 'from_items';
      const payload = {
        name: form.name,
        description: form.description || null,
        imageUrl: form.imageUrl || null,
        priceMode: form.priceMode,
        price: isFromItems ? 0 : Number(form.price),
        comboType: form.comboType,
      };
      if (isChoice) {
        const raw = (form.choiceSlots || []).filter((s) => (s.label || '').trim()).map((s) => ({ label: s.label.trim(), category: (s.category || '').trim() || 'Outro', maxSelections: Math.max(1, Number(s.maxSelections) || 1), required: s.required !== false }));
        payload.choiceSlots = getUniqueChoiceSlots(raw);
        if (!payload.choiceSlots.length) {
          alert('Adicione pelo menos um passo de escolha (ex: "Escolha sua bebida").');
          return;
        }
      } else {
        payload.items = form.items.filter((i) => i.productId).map((i) => ({ productId: i.productId, quantity: Number(i.quantity) || 1 }));
      }
      if (editing) {
        await combosApi.update(editing.id, payload);
      } else {
        await combosApi.create(payload);
      }
      setEditing(null);
      setForm(defaultForm());
      fetchCombos();
    } catch (err) {
      alert(err.message);
    }
  };

  const startEdit = (c) => {
    setEditing(c);
    const uniqueSlots = getUniqueChoiceSlots(c.choiceSlots);
    setForm({
      name: c.name,
      description: c.description || '',
      price: c.price,
      priceMode: c.priceMode === 'from_items' ? 'from_items' : 'fixed',
      comboType: c.comboType === 'choice' ? 'choice' : 'fixed',
      imageUrl: c.imageUrl || '',
      items: (c.items || []).map((i) => ({ productId: i.productId, quantity: i.quantity })),
      choiceSlots: uniqueSlots.map((s) => ({ label: s.label, category: s.category, maxSelections: s.maxSelections ?? 1, required: s.required !== false })),
    });
  };

  const handleDelete = async (id) => {
    if (!confirm('Excluir este combo? Ele ficará inativo e não aparecerá no cardápio.')) return;
    try {
      await combosApi.delete(id);
      if (editing?.id === id) {
        setEditing(null);
        setForm(defaultForm());
      }
      fetchCombos();
    } catch (err) {
      alert(err.message);
    }
  };

  const previewFromItems = useMemo(
    () => comboItemsPreviewTotal(form.items, products),
    [form.items, products]
  );

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Combos</h1>
        <p className="page-desc">Monte combos com produtos. Defina preço fixo ou use a soma dos itens (pizzas/tamanhos).</p>
      </header>
      <form onSubmit={handleSubmit} className="card" style={{ marginBottom: '1rem' }}>
        <h2 className="section-title">{editing ? 'Editar combo' : 'Novo combo'}</h2>
        <div className="product-form-photo">
          <label className="label">Foto do combo</label>
          {form.imageUrl ? (
            <div className="photo-preview">
              <img src={imageUrl(form.imageUrl)} alt="Preview" />
              <div className="photo-preview__actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => fileInputRef.current?.click()}>Trocar</button>
                <button type="button" className="btn btn-outline btn-sm btn-danger" onClick={removeImage}>Remover</button>
              </div>
            </div>
          ) : (
            <div className="photo-upload" onClick={() => fileInputRef.current?.click()}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={handleImageChange}
                style={{ display: 'none' }}
              />
              {uploading ? <span>Enviando...</span> : <span>Clique para enviar imagem</span>}
            </div>
          )}
        </div>
        <input className="input" placeholder="Nome *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
        <input className="input" placeholder="Descrição" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        <div style={{ marginTop: '0.5rem' }}>
          <strong style={{ fontSize: '0.9rem' }}>Tipo do combo</strong>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.35rem' }}>
            <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <input
                type="radio"
                name="comboType"
                checked={form.comboType === 'fixed'}
                onChange={() => setForm((f) => ({ ...f, comboType: 'fixed' }))}
              />
              Fixo (itens pré-definidos)
            </label>
            <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <input
                type="radio"
                name="comboType"
                checked={form.comboType === 'choice'}
                onChange={() => setForm((f) => ({ ...f, comboType: 'choice' }))}
              />
              Escolha (estilo iFood: cliente escolhe por categoria)
            </label>
          </div>
        </div>
        {form.comboType === 'choice' && (
          <div style={{ marginTop: '0.5rem' }}>
            <strong style={{ fontSize: '0.9rem' }}>Passos de escolha</strong>
            <p className="muted-text" style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>Cada passo mostra uma frase (ex: &quot;Escolha sua bebida&quot;) e a lista de produtos da categoria.</p>
            {(form.choiceSlots || []).map((slot, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                <input
                  className="input"
                  placeholder="Ex: Escolha sua bebida"
                  value={slot.label}
                  onChange={(e) => updateChoiceSlot(idx, 'label', e.target.value)}
                  style={{ flex: '1 1 200px' }}
                />
                <select
                  className="input"
                  value={slot.category}
                  onChange={(e) => updateChoiceSlot(idx, 'category', e.target.value)}
                  style={{ minWidth: 120 }}
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>{cat.name}</option>
                  ))}
                  {categories.length === 0 && <option value="Outro">Outro</option>}
                </select>
                <label className="muted-text" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}>
                  Máx. escolhas:
                  <input
                    type="number"
                    min={1}
                    className="input"
                    value={slot.maxSelections ?? 1}
                    onChange={(e) => updateChoiceSlot(idx, 'maxSelections', e.target.value)}
                    style={{ width: 52, padding: '0.35rem' }}
                  />
                </label>
                <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.85rem' }}>
                  <input
                    type="checkbox"
                    checked={slot.required !== false}
                    onChange={(e) => updateChoiceSlot(idx, 'required', e.target.checked)}
                  />
                  Obrigatório
                </label>
                <button type="button" className="btn btn-outline" onClick={() => removeChoiceSlot(idx)}>Remover</button>
              </div>
            ))}
            <button type="button" className="btn btn-outline" style={{ marginTop: '0.5rem' }} onClick={addChoiceSlot}>+ Passo de escolha</button>
          </div>
        )}
        <div style={{ marginTop: '0.5rem' }}>
          <strong style={{ fontSize: '0.9rem' }}>Preço do combo</strong>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.35rem' }}>
            <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <input
                type="radio"
                name="priceMode"
                checked={form.priceMode === 'fixed'}
                onChange={() => setForm((f) => ({ ...f, priceMode: 'fixed' }))}
              />
              Preço fixo
            </label>
            <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <input
                type="radio"
                name="priceMode"
                checked={form.priceMode === 'from_items'}
                onChange={() => setForm((f) => ({ ...f, priceMode: 'from_items' }))}
              />
              Preço pelos itens (soma dos produtos/tamanhos escolhidos no pedido)
            </label>
          </div>
          {form.priceMode === 'fixed' && (
            <input
              type="number"
              step="0.01"
              className="input"
              placeholder="Preço (R$) *"
              value={form.price}
              onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              style={{ marginTop: '0.5rem', maxWidth: 140 }}
              required={form.priceMode === 'fixed'}
            />
          )}
          {form.priceMode === 'from_items' && form.comboType === 'fixed' && form.items.length > 0 && (
            <p className="muted-text" style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>
              Preview (mínimo): R$ {previewFromItems.toFixed(2)} — valor final conforme tamanhos escolhidos pelo cliente.
            </p>
          )}
          {form.priceMode === 'from_items' && form.comboType === 'choice' && (
            <p className="muted-text" style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>
              O valor será a soma dos itens que o cliente escolher em cada passo.
            </p>
          )}
        </div>
        {form.comboType === 'fixed' && (
        <div style={{ marginTop: '0.5rem' }}>
          <strong style={{ fontSize: '0.9rem' }}>Produtos do combo</strong>
          {form.items.map((it, idx) => (
            <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.35rem' }}>
              <select className="input" style={{ flex: 1 }} value={it.productId} onChange={(e) => updateItem(idx, 'productId', e.target.value)}>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <input type="number" min="1" className="input" style={{ width: 60 }} value={it.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} />
              <button type="button" className="btn btn-outline" onClick={() => removeItem(idx)}>Remover</button>
            </div>
          ))}
          <button type="button" className="btn btn-outline" style={{ marginTop: '0.5rem' }} onClick={addItem}>+ Produto</button>
        </div>
        )}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
          <button
            type="submit"
            className="btn"
            disabled={
              ((form.priceMode === 'fixed' && !form.price && form.price !== 0) || uploading) ||
              (form.comboType === 'choice' && !(form.choiceSlots || []).some((s) => (s.label || '').trim()))
            }
          >
            {editing ? 'Salvar' : 'Cadastrar'}
          </button>
          {editing && (
            <button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setForm(defaultForm()); }}>
              Cancelar
            </button>
          )}
        </div>
      </form>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {list.filter((c) => c.active !== false).map((c) => (
          <div key={c.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            {c.imageUrl ? (
              <div style={{ width: 56, height: 56, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}>
                <img src={imageUrl(c.imageUrl)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            ) : null}
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong>{c.name}</strong>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem' }}>
                {c.comboType === 'choice' ? (
                  <span className="product-badge product-badge--combo" style={{ marginRight: '0.35rem' }}>Escolha</span>
                ) : (
                  <span className="product-badge" style={{ marginRight: '0.35rem', background: 'var(--border)', color: 'var(--muted)' }}>Fixo</span>
                )}
                {c.priceMode === 'from_items' ? 'Preço pelos itens' : `R$ ${Number(c.price).toFixed(2)}`}
                {' · '}
                {c.comboType === 'choice' ? `${c.choiceSlots?.length || 0} passos` : `${c.items?.length || 0} itens`}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline" onClick={() => startEdit(c)}>Editar</button>
              <button type="button" className="btn btn-outline" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(c.id)}>Excluir</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
