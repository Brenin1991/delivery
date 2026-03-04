import { useEffect, useState } from 'react';
import { flavors as flavorsApi } from '../api';

export default function Flavors() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', sortOrder: 0 });
  const [error, setError] = useState('');

  const fetchFlavors = () => {
    flavorsApi.list().then(setList).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchFlavors();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await flavorsApi.update(editing.id, form);
      } else {
        await flavorsApi.create(form);
      }
      setEditing(null);
      setForm({ name: '', sortOrder: 0 });
      fetchFlavors();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEdit = (f) => {
    setEditing(f);
    setForm({ name: f.name, sortOrder: f.sortOrder ?? 0 });
  };

  const handleDelete = async (id) => {
    if (!confirm('Remover este sabor?')) return;
    setError('');
    try {
      await flavorsApi.delete(id);
      if (editing?.id === id) {
        setEditing(null);
        setForm({ name: '', sortOrder: 0 });
      }
      fetchFlavors();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Sabores de pizza</h1>
        <p className="page-desc">Cadastre os sabores disponíveis para pizzas. O cliente escolhe na hora do pedido.</p>
      </header>
      {error && <p className="form-error">{error}</p>}
      <div className="form-grid">
        <form onSubmit={handleSubmit} className="card form-card">
          <h2 className="section-title">{editing ? 'Editar sabor' : 'Novo sabor'}</h2>
          <label className="label">Nome</label>
          <input
            className="input"
            placeholder="Ex: Calabresa"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <label className="label">Ordem</label>
          <input
            type="number"
            className="input"
            value={form.sortOrder}
            onChange={(e) => setForm((f) => ({ ...f, sortOrder: Number(e.target.value) || 0 }))}
          />
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">{editing ? 'Salvar' : 'Adicionar'}</button>
            {editing && (
              <button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setForm({ name: '', sortOrder: 0 }); }}>
                Cancelar
              </button>
            )}
          </div>
        </form>
        <div className="card list-card">
          <h2 className="section-title">Sabores cadastrados</h2>
          {list.length === 0 ? (
            <p className="muted-text">Nenhum sabor. Adicione para usar nas pizzas.</p>
          ) : (
            <ul className="entity-list">
              {list.map((f) => (
                <li key={f.id} className="entity-list__item">
                  <div>
                    <strong>{f.name}</strong>
                  </div>
                  <div className="entity-list__actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => startEdit(f)}>Editar</button>
                    <button type="button" className="btn btn-outline btn-sm" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(f.id)}>Excluir</button>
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
