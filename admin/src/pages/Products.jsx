import { useEffect, useState, useRef, useMemo } from 'react';
import { products as productsApi, categories as categoriesApi, uploadImage, imageUrl } from '../api';

export default function Products() {
  const [list, setList] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [form, setForm] = useState({
    name: '',
    description: '',
    price: '',
    category: '',
    imageUrl: '',
    maxFlavors: '',
    active: true,
    comboOnly: false,
    sizes: [], // pizza: [{ name, slices, maxFlavors, price, sortOrder }]
  });
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [sizeModalOpen, setSizeModalOpen] = useState(false);
  const [sizeEditIndex, setSizeEditIndex] = useState(null); // null = novo, number = editar
  const [sizeForm, setSizeForm] = useState({ name: '', slices: 6, maxFlavors: 1, price: '' });
  const fileInputRef = useRef(null);

  const resetForm = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      price: '',
      category: categories[0]?.name ?? '',
      imageUrl: '',
      maxFlavors: '',
      active: true,
      comboOnly: false,
      sizes: [],
    });
  };

  const openFormModal = () => {
    resetForm();
    setFormModalOpen(true);
  };

  const closeFormModal = () => {
    setFormModalOpen(false);
    resetForm();
  };

  const fetchProducts = () => {
    productsApi.listAdmin().then(setList).finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([productsApi.listAdmin(), categoriesApi.list()])
      .then(([products, cats]) => {
        setList(products);
        setCategories(cats);
        if (cats.length > 0 && !form.category) setForm((f) => ({ ...f, category: cats[0].name }));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        name: form.name,
        description: form.description || null,
        price: Number(form.price),
        category: form.category || (categories[0]?.name ?? 'Outro'),
        imageUrl: form.imageUrl || null,
        maxFlavors: form.maxFlavors ? Number(form.maxFlavors) : null,
        active: form.active,
        comboOnly: form.comboOnly === true,
        sizes: form.sizes?.length ? form.sizes.map((s, i) => ({
          name: s.name,
          slices: Number(s.slices) || 6,
          maxFlavors: Math.max(1, Number(s.maxFlavors) || 1),
          price: Number(s.price),
          sortOrder: i,
        })) : undefined,
      };
      if (editing) {
        await productsApi.update(editing.id, payload);
      } else {
        await productsApi.create(payload);
      }
      closeFormModal();
      fetchProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name,
      description: p.description || '',
      price: p.price,
      category: categories.find((c) => c.name.toLowerCase() === (p.category || '').toLowerCase())?.name ?? p.category ?? '',
      imageUrl: p.imageUrl || '',
      maxFlavors: p.maxFlavors ?? '',
      active: p.active !== false,
      comboOnly: p.comboOnly === true,
      sizes: (p.sizes || []).map((s) => ({ name: s.name, slices: s.slices, maxFlavors: s.maxFlavors, price: s.price, sortOrder: s.sortOrder })),
    });
    setFormModalOpen(true);
  };

  const openSizeModal = (idx = null) => {
    if (idx !== null && form.sizes?.[idx]) {
      const s = form.sizes[idx];
      setSizeForm({ name: s.name, slices: s.slices, maxFlavors: s.maxFlavors, price: s.price ?? '' });
      setSizeEditIndex(idx);
    } else {
      setSizeForm({ name: '', slices: 6, maxFlavors: 1, price: '' });
      setSizeEditIndex(null);
    }
    setSizeModalOpen(true);
  };

  const closeSizeModal = () => {
    setSizeModalOpen(false);
    setSizeEditIndex(null);
    setSizeForm({ name: '', slices: 6, maxFlavors: 1, price: '' });
  };

  const saveSizeFromModal = () => {
    const name = (sizeForm.name || '').trim();
    if (!name) return;
    const newSize = {
      name,
      slices: Number(sizeForm.slices) || 6,
      maxFlavors: Math.max(1, Number(sizeForm.maxFlavors) || 1),
      price: Number(sizeForm.price) || 0,
    };
    setForm((f) => {
      const sizes = [...(f.sizes || [])];
      if (sizeEditIndex !== null) {
        sizes[sizeEditIndex] = newSize;
      } else {
        sizes.push(newSize);
      }
      return { ...f, sizes };
    });
    closeSizeModal();
  };

  const removeSize = (idx) => {
    setForm((f) => ({ ...f, sizes: (f.sizes || []).filter((_, i) => i !== idx) }));
  };

  const handleImageChange = async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadImage(file);
      setForm((f) => ({ ...f, imageUrl: url }));
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeImage = () => setForm((f) => ({ ...f, imageUrl: '' }));

  const handleDelete = async (id) => {
    if (!confirm('Excluir este produto? Ele ficará inativo e não aparecerá no cardápio.')) return;
    setError('');
    try {
      await productsApi.delete(id);
      if (editing?.id === id) closeFormModal();
      fetchProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredList = useMemo(() => {
    let result = list.filter((p) => p.active !== false);
    const q = (searchQuery || '').trim().toLowerCase();
    if (q) {
      result = result.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
      );
    }
    if (filterCategory) {
      result = result.filter((p) => (p.category || '').toLowerCase() === filterCategory.toLowerCase());
    }
    return result;
  }, [list, searchQuery, filterCategory]);

  const groupedByCategory = useMemo(() => {
    const map = new Map();
    for (const p of filteredList) {
      const key = (p.category || 'Outro').trim() || 'Outro';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    }
    const order = categories.map((c) => c.name);
    const entries = [...map.entries()].sort(([a], [b]) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return entries;
  }, [filteredList, categories]);

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header page-header--row">
        <div>
          <h1 className="page-title">Produtos</h1>
          <p className="page-desc">Cadastre e edite itens do cardápio.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openFormModal}>
          Novo produto
        </button>
      </header>
      {error && <p className="form-error">{error}</p>}

      <div className="card list-card">
        <h2 className="section-title">Produtos cadastrados</h2>
        <div className="products-filters">
          <input
            type="search"
            className="input products-filters__search"
            placeholder="Buscar por nome, descrição ou categoria..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Buscar produtos"
          />
          <select
            className="input products-filters__category"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filtrar por categoria"
          >
            <option value="">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        {list.length === 0 ? (
          <p className="muted-text">Nenhum produto. Clique em &quot;Novo produto&quot; para cadastrar.</p>
        ) : filteredList.length === 0 ? (
          <p className="muted-text">Nenhum produto encontrado com os filtros aplicados.</p>
        ) : (
          <div className="products-by-category">
            {groupedByCategory.map(([categoryName, products]) => (
              <section key={categoryName} className="products-category-section">
                <h3 className="products-category-section__title">{categoryName}</h3>
                <div className="product-grid">
                  {products.map((p) => (
                    <div key={p.id} className="product-card">
                      <div className="product-card__image">
                        {p.imageUrl ? (
                          <img src={imageUrl(p.imageUrl)} alt={p.name} />
                        ) : (
                          <div className="product-card__placeholder">Sem foto</div>
                        )}
                      </div>
                      <div className="product-card__body">
                        <strong className="product-card__name">{p.name}</strong>
                        <span className="product-card__category">{p.category}</span>
                        {p.comboOnly && (
                          <span className="product-badge product-badge--combo" title="Não aparece no cardápio, apenas em combos">Só combo</span>
                        )}
                        {p.sizes?.length > 0 ? (
                          <p className="product-card__price">{p.sizes.length} tamanho(s) · a partir R$ {Math.min(...p.sizes.map((s) => s.price)).toFixed(2)}</p>
                        ) : (
                          <p className="product-card__price">R$ {Number(p.price).toFixed(2)}</p>
                        )}
                        <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.5rem' }}>
                          <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => startEdit(p)}>Editar</button>
                          <button type="button" className="btn btn-outline btn-sm" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(p.id)}>Excluir</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {formModalOpen && (
        <div className="modal-overlay" onClick={closeFormModal} role="dialog" aria-modal="true" aria-labelledby="product-form-modal-title">
          <div className="modal-content modal-content--form" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSubmit}>
              <div className="modal-header">
                <h3 id="product-form-modal-title">{editing ? 'Editar produto' : 'Novo produto'}</h3>
                <button type="button" className="modal-close" onClick={closeFormModal} aria-label="Fechar">×</button>
              </div>
              <div className="modal-body modal-body--scroll">
                {error && <p className="form-error" style={{ marginTop: 0 }}>{error}</p>}
                <div className="product-form-photo">
            <label className="label">Foto do produto</label>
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

          <label className="label">Nome *</label>
          <input
            className="input"
            placeholder="Ex: Pizza Margherita"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <label className="label">Descrição</label>
          <input
            className="input"
            placeholder="Opcional"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
          <label className="label">Categoria</label>
          <select
            className="input"
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
            {categories.length === 0 && <option value="Outro">Outro</option>}
          </select>
          {(form.category || '').toLowerCase().includes('pizza') && (
            <>
              <label className="label">Máx. sabores (quando não usar tamanhos)</label>
              <input
                type="number"
                min="0"
                className="input"
                placeholder="1 ou 2"
                value={form.maxFlavors}
                onChange={(e) => setForm((f) => ({ ...f, maxFlavors: e.target.value }))}
              />
              <div className="sizes-block">
                <div className="sizes-block__header">
                  <strong className="label">Tamanhos (opcional)</strong>
                  <p className="muted-text sizes-block__hint">Se preencher, o cliente escolhe tamanho e sabores na hora.</p>
                </div>
                {(form.sizes || []).length > 0 ? (
                  <ul className="sizes-list">
                    {(form.sizes || []).map((s, idx) => (
                      <li key={idx} className="size-item">
                        <div className="size-item__info">
                          <span className="size-item__name">{s.name}</span>
                          <span className="size-item__meta">{s.slices} pedaços · até {s.maxFlavors} sabor(es) · R$ {Number(s.price).toFixed(2)}</span>
                        </div>
                        <div className="size-item__actions">
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => openSizeModal(idx)}>Editar</button>
                          <button type="button" className="btn btn-outline btn-sm btn-danger" onClick={() => removeSize(idx)}>Remover</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-text sizes-block__empty">Nenhum tamanho. Adicione para o cliente escolher (ex: Pequena, Média, Grande).</p>
                )}
<button type="button" className="btn btn-outline btn-block" onClick={() => openSizeModal()}>
                + Adicionar tamanho
                </button>
              </div>
            </>
          )}
          <label className="label">Preço (R$) *</label>
          <input
            type="number"
            step="0.01"
            min="0"
            className="input"
            placeholder="0,00"
            value={form.price}
            onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
            required
          />

          {sizeModalOpen && (
            <div className="modal-overlay" onClick={closeSizeModal} role="dialog" aria-modal="true" aria-labelledby="size-modal-title">
              <div className="modal-content modal-content--size" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h3 id="size-modal-title">{sizeEditIndex !== null ? 'Editar tamanho' : 'Novo tamanho'}</h3>
                  <button type="button" className="modal-close" onClick={closeSizeModal} aria-label="Fechar">×</button>
                </div>
                <div className="modal-body">
                  <label className="label">Nome do tamanho *</label>
                  <input
                    className="input"
                    placeholder="Ex: Pequena, Média, Grande"
                    value={sizeForm.name}
                    onChange={(e) => setSizeForm((f) => ({ ...f, name: e.target.value }))}
                  />
                  <div className="form-row form-row--2">
                    <div>
                      <label className="label">Pedaços</label>
                      <input
                        type="number"
                        min="4"
                        max="16"
                        className="input"
                        value={sizeForm.slices}
                        onChange={(e) => setSizeForm((f) => ({ ...f, slices: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="label">Máx. sabores</label>
                      <input
                        type="number"
                        min="1"
                        className="input"
                        value={sizeForm.maxFlavors}
                        onChange={(e) => setSizeForm((f) => ({ ...f, maxFlavors: e.target.value }))}
                      />
                    </div>
                  </div>
                  <label className="label">Preço (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input"
                    placeholder="0,00"
                    value={sizeForm.price}
                    onChange={(e) => setSizeForm((f) => ({ ...f, price: e.target.value }))}
                  />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline" onClick={closeSizeModal}>Cancelar</button>
                  <button type="button" className="btn btn-primary" onClick={saveSizeFromModal} disabled={!(sizeForm.name || '').trim()}>
                    {sizeEditIndex !== null ? 'Salvar' : 'Adicionar'}
                  </button>
                </div>
              </div>
            </div>
          )}
          <label className="label checkbox-label">
            <input
              type="checkbox"
              checked={form.comboOnly}
              onChange={(e) => setForm((f) => ({ ...f, comboOnly: e.target.checked }))}
            />
            Exclusivo para combo (não aparece no cardápio, apenas em combos)
          </label>
          {editing && (
            <label className="label checkbox-label">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
              />
              Ativo no cardápio
            </label>
          )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={closeFormModal}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={uploading}>
                  {editing ? 'Salvar' : 'Cadastrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
