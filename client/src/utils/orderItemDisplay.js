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

/**
 * Formata a exibição de um item do pedido.
 * Para combos, adiciona os nomes dos itens entre parênteses.
 */
export function formatOrderItemName(item) {
  const base = `${item.quantity}x ${item.name}`;
  const custom = parseComboCustomization(item.comboCustomization);
  if (custom?.length) {
    const parts = custom.map((cc) => {
      const name = cc.productName || '?';
      const detail = [cc.sizeName, (cc.flavors || []).join(', ')].filter(Boolean).join(': ');
      return cc.slotLabel ? `${cc.slotLabel}: ${name}${detail ? ` (${detail})` : ''}` : name + (detail ? ` (${detail})` : '');
    });
    if (parts.length) return `${base} (${parts.join(', ')})`;
  }
  const comboItems = item.combo?.items;
  if (comboItems?.length) {
    const parts = comboItems.map((ci) =>
      ci.quantity > 1 ? `${ci.quantity}x ${ci.product?.name || '?'}` : (ci.product?.name || '?')
    );
    if (parts.length) return `${base} (${parts.join(', ')})`;
  }
  return base;
}

/** Só o nome (com itens do combo entre parênteses), para exibir junto com a quantidade separada */
export function formatOrderItemNameOnly(item) {
  const base = item.name;
  const custom = parseComboCustomization(item.comboCustomization);
  if (custom?.length) {
    const parts = custom.map((cc) => {
      const name = cc.productName || '?';
      const detail = [cc.sizeName, (cc.flavors || []).join(', ')].filter(Boolean).join(': ');
      return cc.slotLabel ? `${cc.slotLabel}: ${name}${detail ? ` (${detail})` : ''}` : name + (detail ? ` (${detail})` : '');
    });
    if (parts.length) return `${base} (${parts.join(', ')})`;
  }
  const comboItems = item.combo?.items;
  if (comboItems?.length) {
    const parts = comboItems.map((ci) =>
      ci.quantity > 1 ? `${ci.quantity}x ${ci.product?.name || '?'}` : (ci.product?.name || '?')
    );
    if (parts.length) return `${base} (${parts.join(', ')})`;
  }
  return base;
}
