import { useEffect, useState } from 'react';
import { promotions as promotionsApi, products as productsApi } from '../api';

export default function Promotions() {
  const [list, setList] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: '', description: '', discountType: 'percent', discountValue: '', validFrom: '', validUntil: '', productIds: []
  });

  const fetchPromotions = () => {
    promotionsApi.listAdmin().then(setList);
  };

  useEffect(() => {
    Promise.all([promotionsApi.listAdmin(), productsApi.list()]).then(([pr, p]) => {
      setList(pr);
      setProducts(p);
    }).finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await promotionsApi.create({
        ...form,
        discountValue: Number(form.discountValue),
        validFrom: form.validFrom || new Date().toISOString(),
        validUntil: form.validUntil || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        productIds: form.productIds
      });
      setForm({ name: '', description: '', discountType: 'percent', discountValue: '', validFrom: '', validUntil: '', productIds: [] });
      fetchPromotions();
    } catch (err) {
      alert(err.message);
    }
  };

  const toggleProduct = (id) => {
    setForm((f) => ({
      ...f,
      productIds: f.productIds.includes(id) ? f.productIds.filter((x) => x !== id) : [...f.productIds, id]
    }));
  };

  const handleDelete = async (id) => {
    if (!confirm('Excluir esta promoção? Ela ficará inativa.')) return;
    try {
      await promotionsApi.delete(id);
      fetchPromotions();
    } catch (err) {
      alert(err.message);
    }
  };

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Promoções</h1>
        <p className="page-desc">Crie ofertas por percentual ou valor fixo e vincule a produtos.</p>
      </header>
      <form onSubmit={handleSubmit} className="card" style={{ marginBottom: '1rem' }}>
        <h2 className="section-title">Nova promoção</h2>
        <input className="input" placeholder="Nome *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
        <input className="input" placeholder="Descrição" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        <select className="input" value={form.discountType} onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value }))}>
          <option value="percent">Percentual</option>
          <option value="fixed">Valor fixo</option>
        </select>
        <input type="number" step="0.01" className="input" placeholder={form.discountType === 'percent' ? 'Ex: 10' : 'Ex: 5.00'} value={form.discountValue} onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))} required />
        <label className="label">Válida de</label>
        <input type="datetime-local" className="input" value={form.validFrom} onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))} />
        <label className="label">Válida até</label>
        <input type="datetime-local" className="input" value={form.validUntil} onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))} />
        <div style={{ marginTop: '0.5rem' }}>
          <strong style={{ fontSize: '0.9rem' }}>Produtos (opcional)</strong>
          {products.slice(0, 10).map((p) => (
            <label key={p.id} style={{ display: 'block', marginTop: '0.25rem' }}>
              <input type="checkbox" checked={form.productIds.includes(p.id)} onChange={() => toggleProduct(p.id)} /> {p.name}
            </label>
          ))}
        </div>
        <button type="submit" className="btn" style={{ marginTop: '0.75rem' }}>Criar promoção</button>
      </form>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {list.filter((pr) => pr.active !== false).map((pr) => (
          <div key={pr.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>{pr.name}</strong>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem' }}>
                {pr.discountType === 'percent' ? `${pr.discountValue}%` : `R$ ${pr.discountValue}`} · até {new Date(pr.validUntil).toLocaleDateString('pt-BR')}
              </p>
            </div>
            <button type="button" className="btn btn-outline" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(pr.id)}>Excluir</button>
          </div>
        ))}
      </div>
    </div>
  );
}
