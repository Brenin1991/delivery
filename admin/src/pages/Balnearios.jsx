import { useEffect, useState } from 'react';
import { cities as citiesApi, balnearios as balneariosApi } from '../api';

export default function Balnearios() {
  const [cities, setCities] = useState([]);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ cityId: '', name: '', freight: '' });
  const [error, setError] = useState('');
  const [filterCityId, setFilterCityId] = useState('');

  const fetchCities = () => {
    citiesApi.list().then(setCities).catch(() => {});
  };

  const fetchBalnearios = () => {
    balneariosApi.list(filterCityId || undefined).then(setList).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCities();
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchBalnearios();
  }, [filterCityId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await balneariosApi.create({
        cityId: form.cityId || null,
        name: form.name,
        freight: Number(form.freight)
      });
      setForm({ cityId: form.cityId, name: '', freight: '' });
      fetchBalnearios();
      fetchCities();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Remover esta área de entrega?')) return;
    setError('');
    try {
      await balneariosApi.delete(id);
      fetchBalnearios();
      fetchCities();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading && list.length === 0) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Áreas de entrega</h1>
        <p className="page-desc">Cadastre bairros/balneários por cidade e o valor do frete. O cliente só poderá escolher entre estas áreas.</p>
      </header>

      {cities.length === 0 && (
        <div className="card" style={{ marginBottom: '1rem', background: 'var(--warning-soft)' }}>
          <p style={{ margin: 0 }}>Cadastre primeiro as <strong>Cidades</strong> em Configurações → Cidades.</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card card--compact" style={{ marginBottom: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <label className="label">Cidade</label>
          <select
            className="input"
            style={{ width: 180 }}
            value={form.cityId}
            onChange={(e) => setForm((f) => ({ ...f, cityId: e.target.value }))}
          >
            <option value="">— Selecionar —</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <input className="input" style={{ width: 200 }} placeholder="Nome do bairro/balneário" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
        <input type="number" step="0.01" min="0" className="input" style={{ width: 100 }} placeholder="Frete R$" value={form.freight} onChange={(e) => setForm((f) => ({ ...f, freight: e.target.value }))} required />
        <button type="submit" className="btn btn-primary">Adicionar</button>
      </form>

      <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <label className="label" style={{ margin: 0 }}>Filtrar por cidade:</label>
        <select className="input" style={{ width: 200 }} value={filterCityId} onChange={(e) => setFilterCityId(e.target.value)}>
          <option value="">Todas</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {error && <p style={{ color: 'var(--danger)', marginBottom: '1rem' }}>{error}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {list.map((b) => (
          <div key={b.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span><strong>{b.name}</strong>{b.city ? ` — ${b.city.name}` : ''}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <span>R$ {b.freight.toFixed(2)}</span>
              <button type="button" className="btn btn-outline btn--sm" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(b.id)}>Excluir</button>
            </div>
          </div>
        ))}
      </div>
      {list.length === 0 && !loading && <p className="muted">Nenhuma área cadastrada. Adicione acima (cidade + nome + frete).</p>}
    </div>
  );
}
