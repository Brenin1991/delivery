/**
 * Formata a exibição de um item do pedido.
 * Para combos, adiciona os nomes dos itens entre parênteses; com customização (pizza tamanho/sabores) inclui no texto.
 */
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

/** Monta a lista de itens do combo para exibição: combo fixo usa combo.items (todos); combo escolha usa comboCustomization */
function getComboItemsDescription(item) {
  const comboItems = item.combo?.items;
  const customization = parseComboCustomization(item.comboCustomization);

  /* Combo fixo: lista completa de combo.items (pizza + bebida etc); aplica tamanho/sabores onde houver customização */
  if (comboItems?.length) {
    return comboItems.map((ci) => {
      const productName = (ci.product && ci.product.name) || '?';
      const custom = customization?.find((c) => c.productId === ci.productId);
      if (custom && (custom.sizeName || (Array.isArray(custom.flavors) && custom.flavors.length > 0))) {
        let part = productName;
        if (custom.sizeName) part += ` - ${custom.sizeName}`;
        if (Array.isArray(custom.flavors) && custom.flavors.length > 0) part += ` (${custom.flavors.join(', ')})`;
        return ci.quantity > 1 ? `${ci.quantity}x ${part}` : part;
      }
      return ci.quantity > 1 ? `${ci.quantity}x ${productName}` : productName;
    });
  }
  /* Combo escolha: lista só de comboCustomization (slot + produto + tamanho/sabores) */
  if (customization?.length) {
    return customization.map((cc) => {
      const name = cc.productName || '?';
      const detail = [cc.sizeName, (cc.flavors || []).join(', ')].filter(Boolean).join(': ');
      return cc.slotLabel ? `${cc.slotLabel}: ${name}${detail ? ` (${detail})` : ''}` : name + (detail ? ` (${detail})` : '');
    });
  }
  return null;
}

export function formatOrderItemName(item) {
  let name = item.name;
  if (item.sizeName) name += ` - ${item.sizeName}`;
  const flavorsArr = typeof item.flavors === 'string' ? (() => { try { return JSON.parse(item.flavors); } catch { return []; } })() : item.flavors;
  if (Array.isArray(flavorsArr) && flavorsArr.length > 0) {
    name += ` (${flavorsArr.join(', ')})`;
  }
  const base = `${item.quantity}x ${name}`;
  const comboParts = getComboItemsDescription(item);
  if (comboParts?.length) return `${base} (${comboParts.join(', ')})`;
  return base;
}
