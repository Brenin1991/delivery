import { useEffect, useState } from 'react';
import { tables as tablesApi } from '../api';

export default function Tables() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', sortOrder: 0 });
  const [error, setError] = useState('');

  const fetchTables = () => {
    tablesApi.list().then(setList).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchTables();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await tablesApi.update(editing.id, form);
      } else {
        await tablesApi.create(form);
      }
      setEditing(null);
      setForm({ name: '', sortOrder: 0 });
      fetchTables();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEdit = (t) => {
    setEditing(t);
    setForm({ name: t.name, sortOrder: t.sortOrder ?? 0 });
  };

  const handleDelete = async (id) => {
    if (!confirm('Remover esta mesa? Só é possível excluir mesas sem pedido em aberto.')) return;
    setError('');
    try {
      await tablesApi.delete(id);
      if (editing?.id === id) {
        setEditing(null);
        setForm({ name: '', sortOrder: 0 });
      }
      fetchTables();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Mesas</h1>
        <p className="page-desc">Cadastre as mesas do estabelecimento. Use a aba &quot;Mesas (garçom)&quot; no menu para adicionar pedidos e fechar contas.</p>
      </header>
      {error && <p className="form-error">{error}</p>}
      <div className="form-grid">
        <form onSubmit={handleSubmit} className="card form-card">
          <h2 className="section-title">{editing ? 'Editar mesa' : 'Nova mesa'}</h2>
          <label className="label">Nome</label>
          <input
            className="input"
            placeholder="Ex: Mesa 1, Mesa 2"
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
          <h2 className="section-title">Mesas cadastradas</h2>
          {list.length === 0 ? (
            <p className="muted-text">Nenhuma mesa. Cadastre acima.</p>
          ) : (
            <ul className="entity-list">
              {list.map((t) => (
                <li key={t.id} className="entity-list__item">
                  <span><strong>{t.name}</strong></span>
                  <div className="entity-list__actions">
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => startEdit(t)}>Editar</button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => handleDelete(t.id)}>Excluir</button>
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
