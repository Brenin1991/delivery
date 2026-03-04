import { useEffect, useState } from 'react';
import { categories as categoriesApi } from '../api';

export default function Categories() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', sortOrder: 0 });
  const [error, setError] = useState('');

  const fetchCategories = () => {
    categoriesApi.list().then(setList).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await categoriesApi.update(editing.id, form);
      } else {
        await categoriesApi.create(form);
      }
      setEditing(null);
      setForm({ name: '', sortOrder: 0 });
      fetchCategories();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEdit = (c) => {
    setEditing(c);
    setForm({ name: c.name, sortOrder: c.sortOrder ?? 0 });
  };

  const handleDelete = async (id) => {
    if (!confirm('Remover esta categoria? Produtos que a usam continuarão com o nome gravado.')) return;
    setError('');
    try {
      await categoriesApi.delete(id);
      if (editing?.id === id) {
        setEditing(null);
        setForm({ name: '', sortOrder: 0 });
      }
      fetchCategories();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Categorias</h1>
        <p className="page-desc">Organize o cardápio por categorias (Pizza, Bebida, Sobremesa, etc.). Use em Produtos.</p>
      </header>
      {error && <p className="form-error">{error}</p>}
      <div className="form-grid">
        <form onSubmit={handleSubmit} className="card form-card">
          <h2 className="section-title">{editing ? 'Editar categoria' : 'Nova categoria'}</h2>
          <label className="label">Nome</label>
          <input
            className="input"
            placeholder="Ex: Pizza, Bebida"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <label className="label">Ordem (0 = primeiro)</label>
          <input
            type="number"
            min="0"
            className="input"
            value={form.sortOrder}
            onChange={(e) => setForm((f) => ({ ...f, sortOrder: Number(e.target.value) || 0 }))}
          />
          <div className="form-actions">
            <button type="submit" className="btn">{editing ? 'Salvar' : 'Cadastrar'}</button>
            {editing && (
              <button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setForm({ name: '', sortOrder: 0 }); }}>
                Cancelar
              </button>
            )}
          </div>
        </form>
        <div className="card list-card">
          <h2 className="section-title">Categorias cadastradas</h2>
          {list.length === 0 ? (
            <p className="muted-text">Nenhuma categoria. Cadastre acima.</p>
          ) : (
            <ul className="entity-list">
              {list.map((c) => (
                <li key={c.id} className="entity-list__item">
                  <div>
                    <strong>{c.name}</strong>
                    <span className="muted-text">Ordem: {c.sortOrder}</span>
                  </div>
                  <div className="entity-list__actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => startEdit(c)}>Editar</button>
                    <button type="button" className="btn btn-outline btn-sm btn-danger" onClick={() => handleDelete(c.id)}>Excluir</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
