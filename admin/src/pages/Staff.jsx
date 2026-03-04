import { useEffect, useState } from 'react';
import { auth as authApi } from '../api';

export default function Staff() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ phone: '', name: '', password: '', role: 'attendant' });

  const fetchStaff = () => {
    authApi.listStaff().then(setList).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const normalized = String(form.phone).replace(/\D/g, '');
    if (!normalized || !form.password || !form.role) {
      alert('Preencha telefone, senha e função.');
      return;
    }
    try {
      await authApi.createStaff({ phone: normalized, name: form.name || undefined, password: form.password, role: form.role });
      setForm({ phone: '', name: '', password: '', role: 'attendant' });
      fetchStaff();
    } catch (err) {
      alert(err.message);
    }
  };

  if (loading) return <p className="loading-msg">Carregando...</p>;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Equipe</h1>
        <p className="page-desc">Cadastre atendentes, cozinha e entregadores com acesso ao painel.</p>
      </header>
      <form onSubmit={handleSubmit} className="card" style={{ marginBottom: '1rem' }}>
        <h2 className="section-title">Novo usuário</h2>
        <input className="input" placeholder="Telefone *" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} required />
        <input className="input" placeholder="Nome" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <input type="password" className="input" placeholder="Senha *" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
        <select className="input" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
          <option value="admin">Administrador</option>
          <option value="attendant">Atendente</option>
          <option value="kitchen">Cozinha</option>
          <option value="delivery">Entregador</option>
        </select>
        <button type="submit" className="btn" style={{ marginTop: '0.5rem' }}>Cadastrar</button>
      </form>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {list.map((u) => (
          <div key={u.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>{u.name || u.phone}</strong>
              <span style={{ marginLeft: '0.5rem', color: 'var(--muted)', fontSize: '0.9rem' }}>{u.phone}</span>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>{u.role}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
