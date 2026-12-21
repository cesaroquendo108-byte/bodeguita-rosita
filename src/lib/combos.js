import { round2 } from './rates.js';

export function isComboProduct(product) {
  return Boolean(product?.isCombo && Array.isArray(product.comboItems) && product.comboItems.length);
}

export function computeComboEffectiveStock(product, productsById) {
  if (!product?.isCombo) return Math.max(0, Number(product?.stockUnidades || 0));
  if (!isComboProduct(product)) return 0;
  let available = Infinity;
  for (const item of product.comboItems) {
    const component = productsById.get(item.productId);
    if (!component || component.activo === false || component.isCombo || !(item.qty > 0)) return 0;
    const stock = Math.max(0, Number(component.stockUnidades || 0));
    available = Math.min(available, Math.floor(stock / item.qty));
  }
  return available;
}

export function formatComboComponentsSummary(product, productsById) {
  if (!isComboProduct(product)) return '';
  return product.comboItems.map((item) => {
    const component = productsById.get(item.productId);
    return `${item.qty}x ${component?.name || component?.nombre || item.name || 'Producto'}`;
  }).join(' + ');
}

export function comboTotals(items, productsById) {
  let price = 0;
  let cost = 0;
  for (const { productId, qty } of items) {
    const p = productsById.get(productId);
    if (!p) continue;
    const unitCost = p.costoUnidadUsd > 0
      ? Number(p.costoUnidadUsd)
      : Number(p.costoCajaUsd || 0) / Math.max(1, Number(p.unidadesPorCaja || 1));
    price += round2(p.precioUnidadUsd) * qty;
    cost += round2(unitCost) * qty;
  }
  return { price: round2(price), cost: round2(cost) };
}
