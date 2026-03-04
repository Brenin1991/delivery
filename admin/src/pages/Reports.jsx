import { useState, useEffect, useCallback } from 'react';
import { reports as reportsApi } from '../api';

function formatDate(d) {
  if (!d) return '';
  const x = new Date(d);
  return x.toISOString().slice(0, 10);
}

function defaultFrom() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return formatDate(d);
}

function defaultTo() {
  return formatDate(new Date());
}

function formatDateTime(d) {
  if (!d) return '—';
  const x = new Date(d);
  return x.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function buildReportHtml({ from, to, summary, topItems, byPeriod, byPayment, byZone, byDelivery, byTable, tableHistory, costs, group }) {
  const esc = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const row = (cells) => '<tr>' + cells.map((c) => `<td>${esc(c)}</td>`).join('') + '</tr>';
  let html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Relatório completo — ${esc(from)} a ${esc(to)}</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 24px; color: #1a1a1a; font-size: 13px; }
    h1 { font-size: 1.5rem; margin-bottom: 0.5rem; }
    .period { color: #666; margin-bottom: 1.5rem; }
    section { margin-bottom: 2rem; break-inside: avoid; }
    h2 { font-size: 1.1rem; margin: 0 0 0.75rem 0; border-bottom: 1px solid #ddd; padding-bottom: 0.25rem; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 0.5rem; }
    th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid #eee; }
    th { font-weight: 600; background: #f5f5f5; }
    .cards { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 0.5rem; }
    .card { padding: 12px 16px; background: #f8f8f8; border-radius: 8px; min-width: 120px; }
    .card .value { font-size: 1.25rem; font-weight: 700; display: block; }
    .card .label { font-size: 0.75rem; color: #666; }
    .muted { color: #666; font-size: 0.85rem; margin: 0.5rem 0; }
    @media print { body { padding: 12px; } section { break-inside: avoid; } }
  </style>
</head>
<body>
  <h1>Relatório completo</h1>
  <p class="period">Período: ${esc(from)} a ${esc(to)}</p>
`;
  if (summary) {
    html += `
  <section>
    <h2>Resumo do período</h2>
    <div class="cards">
      <div class="card"><span class="value">${esc(summary.totalPedidos)}</span><span class="label">Total de pedidos</span></div>
      <div class="card"><span class="value">${esc(summary.pedidosEntregues)}</span><span class="label">Pedidos entregues</span></div>
      <div class="card"><span class="value">R$ ${Number(summary.faturamento).toFixed(2)}</span><span class="label">Faturamento</span></div>
      <div class="card"><span class="value">R$ ${Number(summary.totalFrete).toFixed(2)}</span><span class="label">Total frete</span></div>
      <div class="card"><span class="value">R$ ${Number(summary.ticketMedio).toFixed(2)}</span><span class="label">Ticket médio</span></div>
    </div>
  </section>
`;
  }
  if (costs) {
    html += `
  <section>
    <h2>Controle de custos</h2>
    <p class="muted">${esc(costs.observacao)}</p>
    <div class="cards">
      <div class="card"><span class="value">R$ ${Number(costs.faturamento).toFixed(2)}</span><span class="label">Faturamento</span></div>
      <div class="card"><span class="value">R$ ${Number(costs.subtotal).toFixed(2)}</span><span class="label">Subtotal itens</span></div>
      <div class="card"><span class="value">R$ ${Number(costs.totalFrete).toFixed(2)}</span><span class="label">Frete</span></div>
    </div>
  </section>
`;
  }
  if (topItems?.length) {
    html += `
  <section>
    <h2>Itens mais vendidos</h2>
    <table><thead><tr><th>Item</th><th>Qtd</th><th>Pedidos</th><th>Total (R$)</th></tr></thead><tbody>
    ${topItems.map((r) => row([r.name, r.quantity, r.orders, Number(r.total).toFixed(2)])).join('')}
    </tbody></table>
  </section>
`;
  }
  if (byPeriod?.length) {
    html += `
  <section>
    <h2>Faturamento por período (${group === 'month' ? 'mês' : 'dia'})</h2>
    <table><thead><tr><th>Período</th><th>Pedidos</th><th>Frete (R$)</th><th>Total (R$)</th></tr></thead><tbody>
    ${byPeriod.map((r) => row([r.period, r.count, Number(r.freight).toFixed(2), Number(r.total).toFixed(2)])).join('')}
    </tbody></table>
  </section>
`;
  }
  if (byPayment?.length) {
    html += `
  <section>
    <h2>Por forma de pagamento</h2>
    <table><thead><tr><th>Forma</th><th>Pedidos</th><th>Total (R$)</th></tr></thead><tbody>
    ${byPayment.map((r) => row([r.label, r.count, Number(r.total).toFixed(2)])).join('')}
    </tbody></table>
  </section>
`;
  }
  if (byZone?.length) {
    html += `
  <section>
    <h2>Entregas por região</h2>
    <table><thead><tr><th>Cidade</th><th>Bairro/Área</th><th>Entregas</th><th>Total (R$)</th></tr></thead><tbody>
    ${byZone.map((r) => row([r.city, r.balneario, r.deliveries, Number(r.total).toFixed(2)])).join('')}
    </tbody></table>
  </section>
`;
  }
  if (byDelivery?.length) {
    html += `
  <section>
    <h2>Por entregador</h2>
    <table><thead><tr><th>Entregador</th><th>Entregas</th><th>Frete (R$)</th><th>Total (R$)</th></tr></thead><tbody>
    ${byDelivery.map((r) => row([r.deliveryUserName, r.deliveries, Number(r.freight).toFixed(2), Number(r.total).toFixed(2)])).join('')}
    </tbody></table>
  </section>
`;
  }
  if (byTable?.length) {
    html += `
  <section>
    <h2>Vendas por mesa / PDV</h2>
    <table><thead><tr><th>Mesa</th><th>Contas fechadas</th><th>Total (R$)</th></tr></thead><tbody>
    ${byTable.map((r) => row([r.tableName, r.count, Number(r.total).toFixed(2)])).join('')}
    </tbody></table>
  </section>
`;
  }
  if (tableHistory?.length) {
    html += `
  <section>
    <h2>Histórico de vendas (mesas)</h2>
    <table><thead><tr><th>Data/Hora</th><th>Mesa</th><th>Pagamento</th><th>Total (R$)</th></tr></thead><tbody>
    ${tableHistory.map((r) => row([formatDateTime(r.createdAt), r.tableName, r.paymentMethod, Number(r.total).toFixed(2)])).join('')}
    </tbody></table>
  </section>
`;
  }
  html += '</body></html>';
  return html;
}

function exportReportPdf(payload) {
  const html = buildReportHtml(payload);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('style', 'position:fixed;width:0;height:0;border:0;');
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  const doPrint = () => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    iframe.contentWindow.onafterprint = () => document.body.removeChild(iframe);
  };
  if (iframe.contentDocument.readyState === 'complete') doPrint();
  else iframe.contentWindow.onload = doPrint;
}

export default function Reports() {
  const [from, setFrom] = useState(defaultFrom());
  const [to, setTo] = useState(defaultTo());
  const [group, setGroup] = useState('day');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [topItems, setTopItems] = useState([]);
  const [byPeriod, setByPeriod] = useState([]);
  const [byPayment, setByPayment] = useState([]);
  const [byZone, setByZone] = useState([]);
  const [byDelivery, setByDelivery] = useState([]);
  const [costs, setCosts] = useState(null);
  const [byTable, setByTable] = useState([]);
  const [tableHistory, setTableHistory] = useState([]);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    const fromStr = from ? `${from}T00:00:00` : null;
    const toStr = to ? `${to}T23:59:59` : null;
    Promise.all([
      reportsApi.summary(fromStr, toStr).then(setSummary).catch((e) => { setSummary(null); setError(e.message); }),
      reportsApi.topItems(fromStr, toStr, 15).then(setTopItems).catch(() => setTopItems([])),
      reportsApi.byPeriod(fromStr, toStr, group).then(setByPeriod).catch(() => setByPeriod([])),
      reportsApi.byPayment(fromStr, toStr).then(setByPayment).catch(() => setByPayment([])),
      reportsApi.byZone(fromStr, toStr).then(setByZone).catch(() => setByZone([])),
      reportsApi.byDeliveryUser(fromStr, toStr).then(setByDelivery).catch(() => setByDelivery([])),
      reportsApi.costs(fromStr, toStr).then(setCosts).catch(() => setCosts(null)),
      reportsApi.byTable(fromStr, toStr).then(setByTable).catch(() => setByTable([])),
      reportsApi.tableHistory(fromStr, toStr).then(setTableHistory).catch(() => setTableHistory([])),
    ]).finally(() => setLoading(false));
  }, [from, to, group]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Relatórios</h1>
        <p className="page-desc">Vendas, faturamento, itens mais vendidos, entregas por região, por entregador, mesas/PDV e histórico. Exporte o relatório completo em PDF.</p>
      </header>

      <div className="card card--compact" style={{ marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <label className="label">De</label>
          <input type="date" className="input" style={{ width: 'auto', marginBottom: 0 }} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="label">Até</label>
          <input type="date" className="input" style={{ width: 'auto', marginBottom: 0 }} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <label className="label">Agrupar faturamento</label>
          <select className="input" style={{ width: 'auto', marginBottom: 0 }} value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="day">Por dia</option>
            <option value="month">Por mês</option>
          </select>
        </div>
        <button type="button" className="btn btn-primary" onClick={load} disabled={loading}>
          {loading ? 'Carregando...' : 'Atualizar'}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => exportReportPdf({ from, to, summary, topItems, byPeriod, byPayment, byZone, byDelivery, byTable, tableHistory, costs, group })}
          disabled={loading}
        >
          Exportar relatório completo (PDF)
        </button>
      </div>

      {error && <p style={{ color: 'var(--danger)', marginBottom: '1rem' }}>{error}</p>}

      {summary && (
        <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
          <h2 className="orders-section__title">Resumo do período</h2>
          <div className="report-cards">
            <div className="report-card">
              <span className="report-card__value">{summary.totalPedidos}</span>
              <span className="report-card__label">Total de pedidos</span>
            </div>
            <div className="report-card">
              <span className="report-card__value">{summary.pedidosEntregues}</span>
              <span className="report-card__label">Pedidos entregues</span>
            </div>
            <div className="report-card report-card--highlight">
              <span className="report-card__value">R$ {Number(summary.faturamento).toFixed(2)}</span>
              <span className="report-card__label">Faturamento</span>
            </div>
            <div className="report-card">
              <span className="report-card__value">R$ {Number(summary.totalFrete).toFixed(2)}</span>
              <span className="report-card__label">Total frete</span>
            </div>
            <div className="report-card">
              <span className="report-card__value">R$ {Number(summary.ticketMedio).toFixed(2)}</span>
              <span className="report-card__label">Ticket médio</span>
            </div>
          </div>
        </section>
      )}

      {costs && (
        <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
          <h2 className="orders-section__title">Controle de custos (visão faturamento)</h2>
          <p className="muted" style={{ marginBottom: '0.75rem' }}>{costs.observacao}</p>
          <div className="report-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
            <div className="report-card">
              <span className="report-card__value">R$ {Number(costs.faturamento).toFixed(2)}</span>
              <span className="report-card__label">Faturamento</span>
            </div>
            <div className="report-card">
              <span className="report-card__value">R$ {Number(costs.subtotal).toFixed(2)}</span>
              <span className="report-card__label">Subtotal itens</span>
            </div>
            <div className="report-card">
              <span className="report-card__value">R$ {Number(costs.totalFrete).toFixed(2)}</span>
              <span className="report-card__label">Frete</span>
            </div>
          </div>
        </section>
      )}

      <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
        <h2 className="orders-section__title">Itens mais vendidos</h2>
        <p className="orders-section__sub">Somente pedidos entregues</p>
        {topItems.length === 0 ? (
          <p className="orders-section__empty">Nenhum item no período</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Qtd</th>
                <th>Pedidos</th>
                <th>Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {topItems.map((row, i) => (
                <tr key={i}>
                  <td>{row.name}</td>
                  <td>{row.quantity}</td>
                  <td>{row.orders}</td>
                  <td>{Number(row.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
        <h2 className="orders-section__title">Faturamento por período</h2>
        {byPeriod.length === 0 ? (
          <p className="orders-section__empty">Nenhum dado no período</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th>Período</th>
                <th>Pedidos</th>
                <th>Frete (R$)</th>
                <th>Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {byPeriod.map((row) => (
                <tr key={row.period}>
                  <td>{row.period}</td>
                  <td>{row.count}</td>
                  <td>{Number(row.freight).toFixed(2)}</td>
                  <td>{Number(row.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
        <h2 className="orders-section__title">Por forma de pagamento</h2>
        {byPayment.length === 0 ? (
          <p className="orders-section__empty">Nenhum dado no período</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th>Forma</th>
                <th>Pedidos</th>
                <th>Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {byPayment.map((row) => (
                <tr key={row.paymentMethod}>
                  <td>{row.label}</td>
                  <td>{row.count}</td>
                  <td>{Number(row.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
        <h2 className="orders-section__title">Entregas por região</h2>
        <p className="orders-section__sub">Cidade e bairro/área com mais entregas</p>
        {byZone.length === 0 ? (
          <p className="orders-section__empty">Nenhum dado no período</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th>Cidade</th>
                <th>Bairro/Área</th>
                <th>Entregas</th>
                <th>Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {byZone.map((row, i) => (
                <tr key={i}>
                  <td>{row.city}</td>
                  <td>{row.balneario}</td>
                  <td>{row.deliveries}</td>
                  <td>{Number(row.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
        <h2 className="orders-section__title">Por entregador</h2>
        <p className="orders-section__sub">Quantidade de entregas e valor total por entregador</p>
        {byDelivery.length === 0 ? (
          <p className="orders-section__empty">Nenhum dado no período</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th>Entregador</th>
                <th>Entregas</th>
                <th>Frete (R$)</th>
                <th>Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {byDelivery.map((row) => (
                <tr key={row.deliveryUserId || row.deliveryUserName}>
                  <td>{row.deliveryUserName}</td>
                  <td>{row.deliveries}</td>
                  <td>{Number(row.freight).toFixed(2)}</td>
                  <td>{Number(row.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="orders-section" style={{ marginBottom: '1.5rem' }}>
        <h2 className="orders-section__title">Vendas por mesa / PDV</h2>
        <p className="orders-section__sub">Contas fechadas no período por mesa (inclui PDV)</p>
        {byTable.length === 0 ? (
          <p className="orders-section__empty">Nenhuma venda de mesa no período</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th>Mesa</th>
                <th>Contas fechadas</th>
                <th>Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {byTable.map((row) => (
                <tr key={row.tableId}>
                  <td>{row.tableName}</td>
                  <td>{row.count}</td>
                  <td>{Number(row.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="orders-section">
        <h2 className="orders-section__title">Histórico de vendas (mesas)</h2>
        <p className="orders-section__sub">Lista de pedidos de mesa fechados no período</p>
        {tableHistory.length === 0 ? (
          <p className="orders-section__empty">Nenhum pedido de mesa no período</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th>Data/Hora</th>
                <th>Mesa</th>
                <th>Pagamento</th>
                <th>Total (R$)</th>
              </tr>
            </thead>
            <tbody>
              {tableHistory.map((row) => (
                <tr key={row.id}>
                  <td>{formatDateTime(row.createdAt)}</td>
                  <td>{row.tableName}</td>
                  <td>{row.paymentMethod}</td>
                  <td>{Number(row.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
