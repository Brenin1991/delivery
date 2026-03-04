import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { auth, cities as citiesApi, balnearios, orders } from '../api';

const PAYMENT_OPTIONS = [
  { value: 'money', label: 'Dinheiro' },
  { value: 'card', label: 'Cartão' },
  { value: 'pix', label: 'PIX' },
];

/** Aplica dados de último endereço/pagamento do cliente (vindos do servidor) no estado do formulário */
function applyCustomerDelivery(customer, setters) {
  if (!customer) return;
  if (customer.lastAddress != null) setters.setAddress(customer.lastAddress);
  if (customer.lastComplement != null) setters.setComplement(customer.lastComplement);
  if (customer.lastCityId != null) setters.setCityId(customer.lastCityId);
  if (customer.lastDeliveryZoneId != null) setters.setDeliveryZoneId(customer.lastDeliveryZoneId);
  if (customer.lastPaymentMethod != null) setters.setPaymentMethod(customer.lastPaymentMethod);
}

export default function Checkout() {
  const navigate = useNavigate();
  const { items, subtotal, customerPhone, customerName, setCustomer, clearCart } = useCart();

  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState(customerPhone || '');
  const [name, setName] = useState(customerName || '');
  const [identified, setIdentified] = useState(false);

  const [address, setAddress] = useState('');
  const [complement, setComplement] = useState('');
  const [cityId, setCityId] = useState('');
  const [deliveryZoneId, setDeliveryZoneId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('money');
  const [notes, setNotes] = useState('');
  const [freight, setFreight] = useState(0);
  const [citiesList, setCitiesList] = useState([]);
  const [zonesList, setZonesList] = useState([]);
  const [citiesLoadError, setCitiesLoadError] = useState('');
  const [zonesLoadError, setZonesLoadError] = useState('');
  const [locationCaptured, setLocationCaptured] = useState(false);
  const [locationResolving, setLocationResolving] = useState(false);
  const [lat, setLat] = useState(null);
  const [lng, setLng] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [identifyMsg, setIdentifyMsg] = useState('');

  useEffect(() => {
    setCitiesLoadError('');
    citiesApi
      .list()
      .then((data) => {
        setCitiesList(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        setCitiesList([]);
        setCitiesLoadError(err.message || 'Não foi possível carregar as cidades. Verifique se o servidor está rodando.');
      });
  }, []);

  useEffect(() => {
    if (!cityId) {
      setZonesList([]);
      setZonesLoadError('');
      setDeliveryZoneId('');
      setFreight(0);
      return;
    }
    setZonesLoadError('');
    balnearios
      .list(cityId)
      .then((data) => {
        setZonesList(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        setZonesList([]);
        setZonesLoadError(err.message || 'Não foi possível carregar os bairros.');
      });
  }, [cityId]);

  useEffect(() => {
    if (!deliveryZoneId) {
      setFreight(0);
      return;
    }
    const zone = zonesList.find((z) => z.id === deliveryZoneId);
    setFreight(zone ? zone.freight : 0);
  }, [deliveryZoneId, zonesList]);

  const reverseGeocode = async (latitude, longitude) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&addressdetails=1`,
        {
          headers: { 'Accept-Language': 'pt-BR,pt;q=0.9', 'User-Agent': 'DeliveryApp/1.0 (local)' },
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.address) return data.display_name || null;
      const a = data.address;
      const road = a.road || a.pedestrian || a.footway || '';
      const number = a.house_number || '';
      const suburb = a.suburb || a.neighbourhood || a.quarter || '';
      const city = a.city || a.town || a.village || a.municipality || '';
      const state = a.state || '';
      const parts = [];
      if (road) parts.push(number ? `${road}, ${number}` : road);
      if (suburb) parts.push(suburb);
      if (city) parts.push(state ? `${city} - ${state}` : city);
      return parts.length ? parts.join(', ') : (data.display_name || null);
    } catch {
      return null;
    }
  };

  const captureLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocalização não disponível neste navegador.');
      return;
    }
    // No celular, a API de geolocalização só funciona em contexto seguro (HTTPS ou localhost)
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setError('No celular, use o site com HTTPS (ou em localhost) para capturar a localização.');
      return;
    }
    setError('');
    setLocationResolving(true);
    const options = {
      enableHighAccuracy: true,  // força uso de GPS no celular e ajuda a mostrar o pedido de permissão
      timeout: 25000,            // celular pode demorar para obter GPS
      maximumAge: 0,              // não usar posição em cache; pedir posição nova (dispara o prompt)
    };
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = pos.coords.latitude;
        const longitude = pos.coords.longitude;
        setLat(latitude);
        setLng(longitude);
        setLocationCaptured(true);
        try {
          const resolvedAddress = await reverseGeocode(latitude, longitude);
          if (resolvedAddress) setAddress(resolvedAddress);
        } finally {
          setLocationResolving(false);
        }
      },
      (err) => {
        setLocationResolving(false);
        if (err.code === 1) {
          setError('Acesso à localização negado. Permita nas configurações do navegador ou do celular e tente de novo.');
        } else if (err.code === 3) {
          setError('Demorou demais. Verifique se o GPS está ligado e tente novamente.');
        } else if (err.code === 2) {
          setError('Posição indisponível. Verifique o GPS e a conexão.');
        } else {
          setError(err.message || 'Não foi possível obter a localização.');
        }
      },
      options
    );
  };

  const handleStep1Continue = async () => {
    const normalized = String(phone).replace(/\D/g, '');
    if (!normalized || normalized.length < 10) {
      setError('Informe o telefone com DDD');
      setIdentifyMsg('');
      return;
    }
    setError('');
    setIdentifyMsg('');
    setLoading(true);
    try {
      const res = await auth.identify(normalized);
      if (res.found && res.token) {
        localStorage.setItem('token', res.token);
        const customerNameVal = res.customer?.name || name;
        if (res.customer?.name) setName(res.customer.name);
        setIdentified(true);
        setIdentifyMsg('Cadastro encontrado! Dados de endereço foram carregados do servidor se você já pediu antes.');
        applyCustomerDelivery(res.customer, {
          setAddress,
          setComplement,
          setCityId,
          setDeliveryZoneId,
          setPaymentMethod,
        });
        setCustomer(normalized, customerNameVal);
      } else {
        setName('');
        setIdentifyMsg('Cadastro novo. Informe seu nome para continuar.');
      }
    } catch (err) {
      setError(err.message || 'Erro ao buscar cadastro.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep1Next = () => {
    const normalized = String(phone).replace(/\D/g, '');
    if (!normalized) return;
    if (!identified) {
      if (!name.trim()) {
        setError('Informe seu nome para cadastrar.');
        return;
      }
      setLoading(true);
      setError('');
      auth
        .registerCustomer(normalized, name.trim())
        .then((reg) => {
          localStorage.setItem('token', reg.token);
          setCustomer(normalized, name.trim());
          setIdentified(true);
          applyCustomerDelivery(reg.customer, {
            setAddress,
            setComplement,
            setCityId,
            setDeliveryZoneId,
            setPaymentMethod,
          });
          setStep(2);
        })
        .catch((err) => setError(err.message || 'Erro ao cadastrar.'))
        .finally(() => setLoading(false));
      return;
    }
    setStep(2);
  };

  const handleStep2Next = () => {
    if (!address.trim()) {
      setError('Informe o endereço.');
      return;
    }
    if (!deliveryZoneId) {
      setError('Selecione a cidade e o bairro/área de entrega.');
      return;
    }
    setError('');
    setStep(3);
  };

  const handleStep3Next = () => {
    setStep(4);
  };

  const handleConfirmOrder = async () => {
    const normalized = String(phone).replace(/\D/g, '');
    if (!normalized || !address || !paymentMethod) {
      setError('Dados incompletos.');
      return;
    }
    if (!deliveryZoneId) {
      setError('Selecione a cidade e o bairro/área de entrega.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      let token = localStorage.getItem('token');
      if (!token) {
        const reg = await auth.registerCustomer(normalized, name || undefined);
        token = reg.token;
        localStorage.setItem('token', token);
      }
      setCustomer(normalized, name);

      const orderPayload = {
        customerPhone: normalized,
        customerName: name || null,
        paymentMethod,
        address,
        complement: complement || null,
        deliveryZoneId,
        latitude: lat,
        longitude: lng,
        notes: notes || null,
        freight,
        items: items.map((i) => ({
          productId: i.productId || null,
          comboId: i.comboId || null,
          name: i.name,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          sizeId: i.sizeId || null,
          sizeName: i.sizeName || null,
          flavors: i.flavors || null,
          comboCustomization: i.comboCustomization || null,
        })),
      };

      const order = await orders.create(orderPayload);
      try {
        const stored = JSON.parse(localStorage.getItem('client_orders') || '[]');
        stored.unshift({
          id: order.id,
          createdAt: order.createdAt,
          total: order.total,
          status: order.status,
        });
        localStorage.setItem('client_orders', JSON.stringify(stored));
      } catch (_) {}
      clearCart();
      navigate(`/pedido-sucesso/${order.id}`, { replace: true });
    } catch (err) {
      setError(err.message || 'Erro ao enviar pedido');
    } finally {
      setLoading(false);
    }
  };

  const total = subtotal + freight;

  if (items.length === 0 && !loading) {
    return (
      <div className="card" style={{ textAlign: 'center' }}>
        <p>Adicione itens ao carrinho antes de finalizar.</p>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/cardapio')}>
          Ver Cardápio
        </button>
      </div>
    );
  }

  const normalizedPhone = String(phone).replace(/\D/g, '');

  return (
    <div>
      <h1 style={{ marginBottom: '1rem', fontSize: '1.5rem' }}>Checkout</h1>

      {/* Indicador de etapas */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        {[1, 2, 3, 4].map((s) => (
          <span
            key={s}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: 8,
              fontSize: '0.9rem',
              fontWeight: 500,
              background: step === s ? 'var(--accent)' : 'var(--surface)',
              color: step === s ? '#fff' : 'var(--muted)',
            }}
          >
            {s}. {s === 1 ? 'Telefone' : s === 2 ? 'Endereço' : s === 3 ? 'Pagamento' : 'Confirmar'}
          </span>
        ))}
      </div>

      {error && (
        <p style={{ color: 'var(--danger)', marginBottom: '1rem' }}>{error}</p>
      )}

      {/* Step 1: primeiro só telefone; após buscar, mostra nome e botão continuar */}
      {step === 1 && (
        <div className="card">
          <h3 style={{ marginBottom: '0.75rem', fontSize: '1rem' }}>Telefone</h3>
          <p style={{ fontSize: '0.9rem', color: 'var(--muted)', marginBottom: '1rem' }}>
            Informe seu telefone. Se você já pediu antes, seus dados serão carregados.
          </p>
          <label className="label">Telefone *</label>
          <input
            type="tel"
            className="input"
            placeholder="(00) 00000-0000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            style={{ marginBottom: '0.75rem' }}
          />
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleStep1Continue}
            disabled={loading}
            style={{ marginBottom: identifyMsg ? '1rem' : 0 }}
          >
            {loading ? 'Buscando...' : 'Buscar meu cadastro'}
          </button>

          {identifyMsg && (
            <>
              <p style={{ marginBottom: '0.75rem', fontSize: '0.9rem', color: 'var(--muted)' }}>{identifyMsg}</p>
              <label className="label">Nome {!identified ? '*' : ''}</label>
              <input
                type="text"
                className="input"
                placeholder="Seu nome"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ marginBottom: '1rem' }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleStep1Next}
                disabled={loading}
              >
                {loading ? 'Aguarde...' : identified ? 'Próximo: Endereço' : 'Cadastrar e continuar'}
              </button>
            </>
          )}
        </div>
      )}

      {/* Step 2: Endereço */}
      {step === 2 && (
        <div className="card">
          <h3 style={{ marginBottom: '0.75rem', fontSize: '1rem' }}>Endereço de entrega</h3>
          {citiesLoadError && (
            <p style={{ color: 'var(--danger, #c00)', fontSize: '0.9rem', marginBottom: '0.75rem' }}>
              {citiesLoadError}
            </p>
          )}
          <label className="label">Cidade *</label>
          <select
            className="input"
            value={cityId}
            onChange={(e) => { setCityId(e.target.value); setDeliveryZoneId(''); }}
            style={{ marginBottom: '0.75rem' }}
          >
            <option value="">Selecione a cidade</option>
            {citiesList.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {zonesLoadError && cityId && (
            <p style={{ color: 'var(--danger, #c00)', fontSize: '0.9rem', marginBottom: '0.75rem' }}>
              {zonesLoadError}
            </p>
          )}
          <label className="label">Bairro / Área de entrega *</label>
          <select
            className="input"
            value={deliveryZoneId}
            onChange={(e) => setDeliveryZoneId(e.target.value)}
            disabled={!cityId || zonesList.length === 0}
            style={{ marginBottom: '0.75rem' }}
          >
            <option value="">Selecione o bairro ou área</option>
            {zonesList.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} — R$ {Number(z.freight).toFixed(2)}
              </option>
            ))}
          </select>
          <p style={{ marginBottom: '0.5rem', fontSize: '0.85rem', color: 'var(--muted)' }}>
            Use a localização para preencher o endereço (você pode editar).
          </p>
          {typeof window !== 'undefined' && !window.isSecureContext && (
            <p style={{ marginBottom: '0.5rem', fontSize: '0.8rem', color: 'var(--accent)' }}>
              No celular, a localização só funciona com HTTPS. Abra o site pelo link seguro ou use em casa (localhost).
            </p>
          )}
          <button
            type="button"
            className="btn btn-outline"
            onClick={captureLocation}
            disabled={locationResolving}
            style={{ marginBottom: '0.75rem' }}
          >
            {locationResolving ? 'Buscando...' : locationCaptured ? '✓ Localização capturada' : 'Capturar minha localização'}
          </button>
          <label className="label">Endereço completo (rua, número) *</label>
          <input
            type="text"
            className="input"
            placeholder="Rua, número"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            style={{ marginBottom: '0.75rem' }}
          />
          <label className="label">Complemento</label>
          <input
            type="text"
            className="input"
            placeholder="Apto, bloco..."
            value={complement}
            onChange={(e) => setComplement(e.target.value)}
            style={{ marginBottom: '0.75rem' }}
          />
          <p style={{ fontSize: '0.9rem', color: 'var(--muted)', marginBottom: '1rem' }}>
            Frete: R$ {freight.toFixed(2)}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>
              Voltar
            </button>
            <button type="button" className="btn btn-primary" onClick={handleStep2Next}>
              Próximo: Pagamento
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Pagamento */}
      {step === 3 && (
        <div className="card">
          <h3 style={{ marginBottom: '0.75rem', fontSize: '1rem' }}>Forma de pagamento</h3>
          {PAYMENT_OPTIONS.map((opt) => (
            <label key={opt.value} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <input
                type="radio"
                name="payment"
                value={opt.value}
                checked={paymentMethod === opt.value}
                onChange={() => setPaymentMethod(opt.value)}
              />
              {opt.label}
            </label>
          ))}
          <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline" onClick={() => setStep(2)}>
              Voltar
            </button>
            <button type="button" className="btn btn-primary" onClick={handleStep3Next}>
              Ver resumo
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Resumo e confirmar */}
      {step === 4 && (
        <>
          <div className="card">
            <h3 style={{ marginBottom: '0.75rem', fontSize: '1rem' }}>Resumo do pedido</h3>
            <p style={{ marginBottom: '0.25rem' }}><strong>Telefone:</strong> {normalizedPhone}</p>
            <p style={{ marginBottom: '0.25rem' }}><strong>Nome:</strong> {name || '—'}</p>
            <p style={{ marginBottom: '0.25rem' }}><strong>Endereço:</strong> {address}{complement ? `, ${complement}` : ''}</p>
            <p style={{ marginBottom: '0.5rem' }}><strong>Pagamento:</strong> {PAYMENT_OPTIONS.find((o) => o.value === paymentMethod)?.label}</p>
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', marginTop: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}><span>Subtotal</span><span>R$ {subtotal.toFixed(2)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}><span>Frete</span><span>R$ {freight.toFixed(2)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1.1rem' }}><span>Total</span><span>R$ {total.toFixed(2)}</span></div>
            </div>
          </div>
          <div className="card">
            <label className="label">Observações</label>
            <textarea
              className="input"
              rows={2}
              placeholder="Sem cebola, ponto da carne..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
            <button type="button" className="btn btn-outline" onClick={() => setStep(3)}>
              Voltar
            </button>
            <button type="button" className="btn btn-primary" onClick={handleConfirmOrder} disabled={loading}>
              {loading ? 'Enviando...' : 'Confirmar pedido'}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/carrinho')}>
              Cancelar
            </button>
          </div>
        </>
      )}
    </div>
  );
}
