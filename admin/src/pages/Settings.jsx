import { useState } from 'react';
import { settings as settingsApi } from '../api';
import { useNotifications } from '../context/NotificationContext';

const OPTIONS = [
  { key: 'orders', label: 'Pedidos', desc: 'Todos os pedidos, itens e entregas' },
  { key: 'products', label: 'Produtos', desc: 'Produtos, tamanhos e imagens' },
  { key: 'categories', label: 'Categorias', desc: 'Categorias do cardápio' },
  { key: 'flavors', label: 'Sabores', desc: 'Sabores de pizza' },
  { key: 'combos', label: 'Combos', desc: 'Combos e itens dos combos' },
  { key: 'promotions', label: 'Promoções', desc: 'Promoções ativas e vinculadas' },
  { key: 'cities', label: 'Cidades e áreas', desc: 'Cidades e áreas de entrega' },
];

export default function Settings() {
  const { notify } = useNotifications();
  const [password, setPassword] = useState('');
  const [reset, setReset] = useState({});
  const [all, setAll] = useState(false);
  const [loading, setLoading] = useState(false);

  const toggle = (key) => {
    setReset((prev) => ({ ...prev, [key]: !prev[key] }));
    if (all) setAll(false);
  };

  const handleAllChange = (checked) => {
    setAll(checked);
    if (checked) setReset(OPTIONS.reduce((acc, o) => ({ ...acc, [o.key]: true }), {}));
    else setReset({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password.trim()) {
      notify('Digite sua senha para confirmar.', 'error', { sound: false });
      return;
    }
    const payload = all ? { all: true } : reset;
    const hasAny = payload.all === true || Object.values(payload).some(Boolean);
    if (!hasAny) {
      notify('Selecione ao menos uma opção para resetar.', 'error', { sound: false });
      return;
    }
    setLoading(true);
    try {
      await settingsApi.reset(password, payload);
      notify('Dados resetados com sucesso.', 'success');
      setPassword('');
      setReset({});
      setAll(false);
    } catch (err) {
      notify(err.message || 'Erro ao resetar.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Configurações</h1>
        <p className="page-desc">Resetar dados do sistema. Exige sua senha de administrador.</p>
      </header>

      <form onSubmit={handleSubmit} className="card" style={{ maxWidth: 520 }}>
        <h2 className="section-title" style={{ marginBottom: '1rem' }}>Resetar dados</h2>
        <p className="muted-text" style={{ marginBottom: '1rem', fontSize: '0.9rem' }}>
          Marque o que deseja apagar. Equipe e usuários não são removidos.
        </p>

        <label className="checkbox-label" style={{ marginBottom: '1rem' }}>
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => handleAllChange(e.target.checked)}
          />
          <span><strong>Resetar tudo</strong> (pedidos, produtos, categorias, sabores, combos, promoções, cidades e áreas)</span>
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {OPTIONS.map(({ key, label, desc }) => (
            <label key={key} className="checkbox-label">
              <input
                type="checkbox"
                checked={reset[key] === true}
                onChange={() => toggle(key)}
                disabled={all}
              />
              <span>
                <strong>{label}</strong>
                <span className="muted-text" style={{ display: 'block', fontSize: '0.85rem', marginTop: 2 }}>{desc}</span>
              </span>
            </label>
          ))}
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <label className="label">Sua senha (obrigatório)</label>
          <input
            type="password"
            className="input"
            placeholder="Senha do administrador"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </div>

        <button
          type="submit"
          className="btn btn-danger"
          disabled={loading}
        >
          {loading ? 'Resetando...' : 'Resetar dados selecionados'}
        </button>
      </form>
    </div>
  );
}
