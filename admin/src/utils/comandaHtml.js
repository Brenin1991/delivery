function parseComboCustomization(comboCustomization) {
  if (!comboCustomization) return null;
  if (Array.isArray(comboCustomization)) return comboCustomization;
  try {
    const parsed = JSON.parse(comboCustomization);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Monta a lista de itens do combo: fixo = combo.items (todos); escolha = comboCustomization */
function getComboItemsDescription(i) {
  const comboItems = i.combo?.items;
  const customization = parseComboCustomization(i.comboCustomization);

  if (comboItems?.length) {
    return comboItems.map((ci) => {
      const productName = ci.product?.name || '?';
      const c = customization?.find((x) => x.productId === ci.productId);
      if (c && (c.sizeName || (Array.isArray(c.flavors) && c.flavors.length > 0))) {
        let part = productName;
        if (c.sizeName) part += ` - ${c.sizeName}`;
        if (Array.isArray(c.flavors) && c.flavors.length > 0) part += ` (${c.flavors.join(', ')})`;
        return ci.quantity > 1 ? `${ci.quantity}x ${part}` : part;
      }
      return ci.quantity > 1 ? `${ci.quantity}x ${productName}` : productName;
    });
  }
  if (customization?.length) {
    return customization.map((cc) => {
      const name = cc.productName || '?';
      const detail = [cc.sizeName, (cc.flavors || []).join(', ')].filter(Boolean).join(': ');
      return cc.slotLabel ? `${cc.slotLabel}: ${name}${detail ? ` (${detail})` : ''}` : name + (detail ? ` (${detail})` : '');
    });
  }
  return null;
}

function formatItemName(i) {
  let base = i.name;
  if (i.sizeName) base += ` - ${i.sizeName}`;
  const flavorsArr = typeof i.flavors === 'string' ? (() => { try { return JSON.parse(i.flavors); } catch { return []; } })() : i.flavors;
  if (Array.isArray(flavorsArr) && flavorsArr.length > 0) {
    base += ` (${flavorsArr.join(', ')})`;
  }
  const comboParts = getComboItemsDescription(i);
  if (comboParts?.length) return `${base} (${comboParts.join(', ')})`;
  return base;
}

export function buildComandaHtml(order) {
  const items = (order.items || [])
    .map(
      (i) =>
        `<tr><td>${i.quantity}x</td><td>${formatItemName(i)}</td><td>R$ ${i.total.toFixed(2)}</td></tr>`
    )
    .join('');
  const statusLabels = {
    pending: 'Aguardando',
    confirmed: 'Confirmado',
    preparing: 'Em preparo',
    ready: 'Pronto',
    out_for_delivery: 'Saiu p/ entrega',
    delivered: 'Entregue',
    cancelled: 'Cancelado',
  };
  const status = statusLabels[order.status] || order.status;
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Comanda #${order.id?.slice(0, 8) || ''}</title>
  <style>
    body { font-family: monospace; font-size: 12px; max-width: 280px; margin: 0 auto; padding: 12px; }
    h1 { font-size: 14px; margin: 0 0 8px 0; border-bottom: 1px solid #000; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    td { padding: 2px 4px; }
    .total { font-weight: bold; margin-top: 8px; }
    .address { margin-top: 8px; font-size: 11px; }
    .meta { color: #666; font-size: 10px; margin-top: 8px; }
    .fiscal-disclaimer { margin-top: 12px; font-size: 10px; color: #666; text-align: center; border-top: 1px solid #ccc; padding-top: 8px; }
  </style>
</head>
<body>
  <h1>COMANDA #${order.id?.slice(0, 8) || ''}</h1>
  <div class="meta">${new Date(order.createdAt).toLocaleString('pt-BR')} | ${status}</div>
  <table>
    <thead><tr><th>Qtd</th><th>Item</th><th>Valor</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <div>Subtotal: R$ ${(order.subtotal || 0).toFixed(2)}</div>
  <div>Frete: R$ ${(order.freight || 0).toFixed(2)}</div>
  <div class="total">TOTAL: R$ ${(order.total || 0).toFixed(2)}</div>
  <div class="address">
    <strong>Cliente:</strong> ${order.customerName || order.customerPhone || '-'}<br>
    <strong>Tel:</strong> ${order.customerPhone || '-'}<br>
    <strong>Endereço:</strong> ${order.address || '-'}${order.complement ? ` - ${order.complement}` : ''}<br>
    ${order.neighborhood ? `<strong>Bairro:</strong> ${order.neighborhood}<br>` : ''}
    ${order.balneario ? `<strong>Balneário:</strong> ${order.balneario}<br>` : ''}
    ${order.city ? `<strong>Cidade:</strong> ${order.city}<br>` : ''}
    ${order.latitude != null && order.longitude != null ? `<strong>Localização GPS:</strong> ${Number(order.latitude).toFixed(6)}, ${Number(order.longitude).toFixed(6)} <a href="https://www.google.com/maps?q=${order.latitude},${order.longitude}" target="_blank" rel="noopener">Ver no mapa</a><br>` : ''}
    ${order.notes ? `<strong>Obs:</strong> ${order.notes}` : ''}
  </div>
  <div class="meta">Pagamento: ${order.paymentMethod || '-'}</div>
  <div class="fiscal-disclaimer">Este documento não tem valor fiscal.</div>
</body>
</html>`;
}

const PAYMENT_LABELS = { money: 'Dinheiro', card: 'Cartão', pix: 'PIX' };

/** Recibo para pedido de mesa (fechamento de conta). options: { paymentMethod?, amountReceived?, splitCount?, splitByItems?: { itemPayers: number[], numPeople: number } } */
export function buildReciboHtml(order, options = {}) {
  const orderItems = order.items || [];
  const total = Number(order.total) || 0;
  const paymentMethod = options.paymentMethod || order.paymentMethod;
  const paymentLabel = PAYMENT_LABELS[paymentMethod] || paymentMethod || '-';
  const amountReceived = options.amountReceived != null ? Number(options.amountReceived) : null;
  const splitCount = options.splitCount != null ? Math.max(1, Math.floor(Number(options.splitCount))) : null;
  const troco = amountReceived != null && amountReceived > total ? amountReceived - total : null;
  const valorPorPessoa = splitCount > 1 ? total / splitCount : null;
  const splitByItems = options.splitByItems && Array.isArray(options.splitByItems.itemPayers) && options.splitByItems.numPeople >= 2;

  let itemsBlock;
  if (splitByItems) {
    const { itemPayers, numPeople, paymentMethods, amountReceivedPerPerson } = options.splitByItems;
    const parts = [];
    for (let p = 0; p < numPeople; p++) {
      const personItems = orderItems
        .map((i, idx) => ({ item: i, payer: itemPayers[idx] ?? 0 }))
        .filter((x) => x.payer === p);
      if (personItems.length === 0) continue;
      const rows = personItems
        .map((x) => x.item)
        .map((i) => `<tr><td>${i.quantity}x</td><td>${formatItemName(i)}</td><td>R$ ${i.total.toFixed(2)}</td></tr>`)
        .join('');
      const personTotal = personItems.reduce((s, x) => s + (x.item.total || 0), 0);
      const personPayment = (paymentMethods && paymentMethods[p]) || 'money';
      const personPaymentLabel = PAYMENT_LABELS[personPayment] || personPayment;
      const amountReceived = amountReceivedPerPerson && amountReceivedPerPerson[p] != null ? Number(amountReceivedPerPerson[p]) : null;
      const personTroco = amountReceived != null && amountReceived >= personTotal ? amountReceived - personTotal : null;
      let personPaymentLine = `Pagamento: ${personPaymentLabel}`;
      if (personPayment === 'money' && amountReceived != null && amountReceived > 0) {
        personPaymentLine += ` · Valor recebido: R$ ${amountReceived.toFixed(2)}`;
        if (personTroco != null) personPaymentLine += ` · Troco: R$ ${personTroco.toFixed(2)}`;
      }
      parts.push(`
        <div class="recibo-person-block">
          <div class="recibo-person-title">Pessoa ${p + 1} · ${personPaymentLine}</div>
          <table><thead><tr><th>Qtd</th><th>Item</th><th>Valor</th></tr></thead><tbody>${rows}</tbody></table>
          <div class="recibo-person-total">Total: R$ ${personTotal.toFixed(2)}</div>
        </div>`);
    }
    itemsBlock = parts.join('');
  } else {
    const items = orderItems
      .map((i) => `<tr><td>${i.quantity}x</td><td>${formatItemName(i)}</td><td>R$ ${i.total.toFixed(2)}</td></tr>`)
      .join('');
    itemsBlock = `
  <table>
    <thead><tr><th>Qtd</th><th>Item</th><th>Valor</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <div>Subtotal: R$ ${(order.subtotal || 0).toFixed(2)}</div>`;
  }

  let paymentBlock = `<div class="meta">Forma de pagamento: ${paymentLabel}</div>`;
  if (amountReceived != null && amountReceived > 0) {
    paymentBlock += `<div class="meta">Valor recebido: R$ ${amountReceived.toFixed(2)}</div>`;
    if (troco != null) paymentBlock += `<div class="payment-troco">Troco: R$ ${troco.toFixed(2)}</div>`;
  }
  if (splitByItems) {
    paymentBlock += `<div class="meta">Conta dividida por itens (cada um paga o seu)</div>`;
  } else if (splitCount > 1 && valorPorPessoa != null) {
    paymentBlock += `<div class="meta">Dividido em ${splitCount} pessoa(s)</div>`;
    paymentBlock += `<div class="payment-split">Cada um paga: R$ ${valorPorPessoa.toFixed(2)}</div>`;
  }

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Recibo - ${order.table?.name || order.customerName || ''}</title>
  <style>
    body { font-family: monospace; font-size: 12px; max-width: 320px; margin: 0 auto; padding: 16px; }
    h1 { font-size: 16px; margin: 0 0 8px 0; border-bottom: 2px solid #000; padding-bottom: 6px; text-align: center; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    td { padding: 3px 4px; }
    .total { font-weight: bold; font-size: 14px; margin-top: 12px; }
    .recibo-person-block { margin-top: 14px; padding-top: 10px; border-top: 1px dashed #999; }
    .recibo-person-title { font-weight: bold; font-size: 11px; margin-bottom: 4px; }
    .recibo-person-total { font-weight: bold; font-size: 12px; margin-top: 4px; }
    .payment-troco { font-weight: bold; font-size: 13px; margin-top: 6px; }
    .payment-split { font-weight: bold; font-size: 12px; margin-top: 4px; }
    .meta { color: #666; font-size: 10px; margin-top: 8px; }
    .fiscal-disclaimer { margin-top: 16px; font-size: 10px; color: #666; text-align: center; border-top: 1px solid #ccc; padding-top: 10px; }
  </style>
</head>
<body>
  <h1>RECIBO</h1>
  <div class="meta">${order.table?.name || order.customerName || 'Mesa'} · Pedido #${order.id?.slice(0, 8) || ''}</div>
  <div class="meta">Aberto: ${new Date(order.createdAt).toLocaleString('pt-BR')}</div>
  <div class="meta">Encerrado: ${new Date().toLocaleString('pt-BR')}</div>
  ${itemsBlock}
  <div class="total">TOTAL: R$ ${total.toFixed(2)}</div>
  ${paymentBlock}
  <div class="fiscal-disclaimer">Este documento não tem valor fiscal.</div>
</body>
</html>`;
}

export function canPrint() {
  return typeof window !== 'undefined' && window.electronAPI?.printComanda;
}

/**
 * Comanda de um lance (itens adicionados depois) para a cozinha.
 * items: array de { name, quantity, unitPrice, sizeName?, flavors? }
 */
function formatLanceItemName(item) {
  let base = item.name;
  if (item.sizeName) base += ` - ${item.sizeName}`;
  const flavors = item.flavors;
  if (Array.isArray(flavors) && flavors.length > 0) base += ` (${flavors.join(', ')})`;
  return base;
}

export function buildComandaLanceHtml(tableName, orderCode, items) {
  if (!items?.length) return '';
  const rows = items
    .map((i) => {
      const total = (i.quantity ?? 1) * (i.unitPrice ?? 0);
      return `<tr><td>${i.quantity ?? 1}x</td><td>${formatLanceItemName(i)}</td><td>R$ ${total.toFixed(2)}</td></tr>`;
    })
    .join('');
  const subtotal = items.reduce((s, i) => s + (i.quantity ?? 1) * (i.unitPrice ?? 0), 0);
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Comanda adicional - ${tableName}</title>
  <style>
    body { font-family: monospace; font-size: 12px; max-width: 280px; margin: 0 auto; padding: 12px; }
    h1 { font-size: 14px; margin: 0 0 8px 0; border-bottom: 1px solid #000; padding-bottom: 4px; }
    .lance-badge { background: #333; color: #fff; padding: 2px 6px; border-radius: 4px; font-size: 10px; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    td { padding: 2px 4px; }
    .total { font-weight: bold; margin-top: 8px; }
    .meta { color: #666; font-size: 10px; margin-top: 8px; }
    .fiscal-disclaimer { margin-top: 12px; font-size: 10px; color: #666; text-align: center; border-top: 1px solid #ccc; padding-top: 8px; }
  </style>
</head>
<body>
  <h1>COMANDA ADICIONAL</h1>
  <div class="meta"><span class="lance-badge">${escapeHtml(tableName)}</span> · Pedido #${escapeHtml(orderCode)} · ${new Date().toLocaleString('pt-BR')}</div>
  <table>
    <thead><tr><th>Qtd</th><th>Item</th><th>Valor</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="total">Subtotal deste lance: R$ ${subtotal.toFixed(2)}</div>
  <div class="fiscal-disclaimer">Este documento não tem valor fiscal.</div>
</body>
</html>`;
}

function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Imprimir comanda: no Electron usa IPC; no browser abre janela e chama print. */
export async function printComanda(order) {
  const html = buildComandaHtml(order);
  if (typeof window !== 'undefined' && window.electronAPI?.printComanda) {
    await window.electronAPI.printComanda(html);
    return;
  }
  // Fallback no browser: abrir janela com o HTML e imprimir
  if (typeof window === 'undefined') return;
  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (!w) {
    console.warn('Popup bloqueado: permita pop-ups para imprimir comanda.');
    return;
  }
  w.document.write(html);
  w.document.close();
  w.focus();
  const doPrint = () => {
    w.print();
    w.afterprint = () => w.close();
  };
  if (w.document.readyState === 'complete') {
    doPrint();
  } else {
    w.onload = doPrint;
  }
}

/** Imprimir recibo (pedido de mesa). options: { paymentMethod?, amountReceived?, splitCount? } */
export async function printRecibo(order, options) {
  const html = buildReciboHtml(order, options);
  if (typeof window !== 'undefined' && window.electronAPI?.printComanda) {
    await window.electronAPI.printComanda(html);
    return;
  }
  if (typeof window === 'undefined') return;
  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (!w) {
    console.warn('Popup bloqueado: permita pop-ups para imprimir recibo.');
    return;
  }
  w.document.write(html);
  w.document.close();
  w.focus();
  const doPrint = () => {
    w.print();
    w.afterprint = () => w.close();
  };
  if (w.document.readyState === 'complete') doPrint();
  else w.onload = doPrint;
}

/** Recibo de uma única pessoa (quando divide por itens). splitByItems: { itemPayers, numPeople, paymentMethods?, amountReceivedPerPerson? } */
export function buildReciboPessoaHtml(order, personIndex, splitByItems) {
  if (!splitByItems || !Array.isArray(splitByItems.itemPayers)) return '';
  const orderItems = order.items || [];
  const personItems = orderItems
    .map((i, idx) => ({ item: i, payer: splitByItems.itemPayers[idx] ?? 0 }))
    .filter((x) => x.payer === personIndex)
    .map((x) => x.item);
  if (personItems.length === 0) return '';
  const personTotal = personItems.reduce((s, i) => s + (i.total || 0), 0);
  const paymentMethods = splitByItems.paymentMethods || [];
  const personPayment = paymentMethods[personIndex] || 'money';
  const personPaymentLabel = PAYMENT_LABELS[personPayment] || personPayment;
  const amountReceivedPerPerson = splitByItems.amountReceivedPerPerson || [];
  const amountReceived = amountReceivedPerPerson[personIndex] != null ? Number(amountReceivedPerPerson[personIndex]) : null;
  const personTroco = amountReceived != null && amountReceived >= personTotal ? amountReceived - personTotal : null;

  const rows = personItems
    .map((i) => `<tr><td>${i.quantity}x</td><td>${formatItemName(i)}</td><td>R$ ${i.total.toFixed(2)}</td></tr>`)
    .join('');
  let paymentLine = `Forma de pagamento: ${personPaymentLabel}`;
  if (personPayment === 'money' && amountReceived != null && amountReceived > 0) {
    paymentLine += ` · Valor recebido: R$ ${amountReceived.toFixed(2)}`;
    if (personTroco != null) paymentLine += ` · Troco: R$ ${personTroco.toFixed(2)}`;
  }

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Recibo - ${order.table?.name || order.customerName || ''} - Pessoa ${personIndex + 1}</title>
  <style>
    body { font-family: monospace; font-size: 12px; max-width: 320px; margin: 0 auto; padding: 16px; }
    h1 { font-size: 16px; margin: 0 0 8px 0; border-bottom: 2px solid #000; padding-bottom: 6px; text-align: center; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    td { padding: 3px 4px; }
    .total { font-weight: bold; font-size: 14px; margin-top: 12px; }
    .meta { color: #666; font-size: 10px; margin-top: 8px; }
    .fiscal-disclaimer { margin-top: 16px; font-size: 10px; color: #666; text-align: center; border-top: 1px solid #ccc; padding-top: 10px; }
  </style>
</head>
<body>
  <h1>RECIBO — PESSOA ${personIndex + 1}</h1>
  <div class="meta">${order.table?.name || order.customerName || 'Mesa'} · Pedido #${order.id?.slice(0, 8) || ''}</div>
  <div class="meta">${new Date().toLocaleString('pt-BR')}</div>
  <table>
    <thead><tr><th>Qtd</th><th>Item</th><th>Valor</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="total">TOTAL: R$ ${personTotal.toFixed(2)}</div>
  <div class="meta">${paymentLine}</div>
  <div class="fiscal-disclaimer">Este documento não tem valor fiscal.</div>
</body>
</html>`;
}

/** Recibo de uma única pessoa (dividir conta — valor igual). totalPerPerson = valor que essa pessoa paga. */
export function buildReciboPessoaEqualHtml(order, personIndex, totalPerPerson, options = {}) {
  const paymentMethod = options.paymentMethod || 'money';
  const paymentLabel = PAYMENT_LABELS[paymentMethod] || paymentMethod;
  const amountReceived = options.amountReceived != null ? Number(options.amountReceived) : null;
  const troco = amountReceived != null && amountReceived >= totalPerPerson ? amountReceived - totalPerPerson : null;
  let paymentLine = `Forma de pagamento: ${paymentLabel}`;
  if (paymentMethod === 'money' && amountReceived != null && amountReceived > 0) {
    paymentLine += ` · Valor recebido: R$ ${amountReceived.toFixed(2)}`;
    if (troco != null) paymentLine += ` · Troco: R$ ${troco.toFixed(2)}`;
  }
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Recibo - ${order.table?.name || order.customerName || ''} - Pessoa ${personIndex + 1}</title>
  <style>
    body { font-family: monospace; font-size: 12px; max-width: 320px; margin: 0 auto; padding: 16px; }
    h1 { font-size: 16px; margin: 0 0 8px 0; border-bottom: 2px solid #000; padding-bottom: 6px; text-align: center; }
    .total { font-weight: bold; font-size: 14px; margin-top: 12px; }
    .meta { color: #666; font-size: 10px; margin-top: 8px; }
    .fiscal-disclaimer { margin-top: 16px; font-size: 10px; color: #666; text-align: center; border-top: 1px solid #ccc; padding-top: 10px; }
  </style>
</head>
<body>
  <h1>RECIBO — PESSOA ${personIndex + 1}</h1>
  <div class="meta">${order.table?.name || order.customerName || 'Mesa'} · Pedido #${order.id?.slice(0, 8) || ''}</div>
  <div class="meta">Conta dividida em partes iguais</div>
  <div class="meta">${new Date().toLocaleString('pt-BR')}</div>
  <div class="total">TOTAL: R$ ${Number(totalPerPerson).toFixed(2)}</div>
  <div class="meta">${paymentLine}</div>
  <div class="fiscal-disclaimer">Este documento não tem valor fiscal.</div>
</body>
</html>`;
}

/** Imprimir recibo de uma pessoa (dividir conta — valor igual). */
export async function printReciboPessoaEqual(order, personIndex, totalPerPerson, options) {
  const html = buildReciboPessoaEqualHtml(order, personIndex, totalPerPerson, options);
  if (typeof window !== 'undefined' && window.electronAPI?.printComanda) {
    await window.electronAPI.printComanda(html);
    return;
  }
  if (typeof window === 'undefined') return;
  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (!w) {
    console.warn('Popup bloqueado: permita pop-ups para imprimir recibo.');
    return;
  }
  w.document.write(html);
  w.document.close();
  w.focus();
  const doPrint = () => {
    w.print();
    w.afterprint = () => w.close();
  };
  if (w.document.readyState === 'complete') doPrint();
  else w.onload = doPrint;
}

/** Imprimir recibo de uma única pessoa (confirmar pagamento e imprimir). */
export async function printReciboPessoa(order, personIndex, splitByItems) {
  const html = buildReciboPessoaHtml(order, personIndex, splitByItems);
  if (!html) return;
  if (typeof window !== 'undefined' && window.electronAPI?.printComanda) {
    await window.electronAPI.printComanda(html);
    return;
  }
  if (typeof window === 'undefined') return;
  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (!w) {
    console.warn('Popup bloqueado: permita pop-ups para imprimir recibo.');
    return;
  }
  w.document.write(html);
  w.document.close();
  w.focus();
  const doPrint = () => {
    w.print();
    w.afterprint = () => w.close();
  };
  if (w.document.readyState === 'complete') doPrint();
  else w.onload = doPrint;
}

/** Imprimir comanda do lance (novos itens adicionados à mesa) para a cozinha. */
export async function printComandaLance(tableName, orderCode, items) {
  if (!items?.length) return;
  const html = buildComandaLanceHtml(tableName, orderCode, items);
  if (typeof window !== 'undefined' && window.electronAPI?.printComanda) {
    await window.electronAPI.printComanda(html);
    return;
  }
  if (typeof window === 'undefined') return;
  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (!w) {
    console.warn('Popup bloqueado: permita pop-ups para imprimir comanda.');
    return;
  }
  w.document.write(html);
  w.document.close();
  w.focus();
  const doPrint = () => {
    w.print();
    w.afterprint = () => w.close();
  };
  if (w.document.readyState === 'complete') doPrint();
  else w.onload = doPrint;
}
