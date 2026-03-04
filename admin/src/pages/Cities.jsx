import { useEffect, useState } from 'react';
import { cities as citiesApi } from '../api';

export default function Cities() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', sortOrder: 0 });
  const [error, setError] = useState('');

  const fetchCities = () => {
    citiesApi.list().then(setList).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCities();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await citiesApi.update(editing.id, form);
      } else {
        await citiesApi.create(form);
      }
      setEditing(null);
      setForm({ name: '', sortOrder: 0 });
      fetchCities();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEdit = (c) => {
    setEditing(c);
    setForm({ name: c.name, sortOrder: c.sortOrder ?? 0 });
  };

  const handleDelete = async (id) => {
    if (!confirm('Remover esta cidade? Áreas de entrega vinculadas ficarão sem cidade.')) return;
    setError('');
    try {
      await citiesApi.delete(id);
      if (editing?.id === id) {
        setEditing(null);
        setForm({ name: '', sortOrder: 0 });
      }
      fetchCities();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Cidades</h1>
        <p className="page-desc">Cadastre as cidades onde o restaurante entrega. Depois cadastre as áreas (bairros/balneários) em cada cidade.</p>
      </header>

      <form onSubmit={handleSubmit} className="card card--compact" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <label className="label">Nome da cidade</label>
            <input
              className="input"
              style={{ width: 220 }}
              placeholder="Ex: Camboriú"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Ordem</label>
            <input
              type="number"
              className="input"
              style={{ width: 80 }}
              value={form.sortOrder}
              onChange={(e) => setForm((f) => ({ ...f, sortOrder: Number(e.target.value) || 0 }))}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            {editing ? 'Salvar' : 'Adicionar'}
          </button>
          {editing && (
            <button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setForm({ name: '', sortOrder: 0 }); }}>
              Cancelar
            </button>
          )}
        </div>
      </form>

      {error && <p style={{ color: 'var(--danger)', marginBottom: '1rem' }}>{error}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {list.map((c) => (
          <div key={c.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span><strong>{c.name}</strong>{c.balnearios?.length ? ` (${c.balnearios.length} área${c.balnearios.length !== 1 ? 's' : ''})` : ''}</span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline btn--sm" onClick={() => startEdit(c)}>Editar</button>
              <button type="button" className="btn btn-outline btn--sm" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(c.id)}>Excluir</button>
            </div>
          </div>
        ))}
      </div>
      {list.length === 0 && <p className="muted">Nenhuma cidade cadastrada. Adicione para depois cadastrar áreas de entrega.</p>}
    </div>
  );
}
