import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.jsx')) {
      const filename = fileURLToPath(url);
      const source = fs.readFileSync(filename, 'utf8');
      return {
        format: 'module',
        shortCircuit: true,
        source,
      };
    }
    return nextLoad(url, context);
  },
});

import { ACTIONS, can } from '../src/lib/permissions.js';
import { buildCashClosing } from '../src/lib/cashClosing.js';

const {
  mergeDatasetsSmart, computeSaleDraft, applyDebtPaymentDraft, applyPartialReturnDraft,
  restoreStockFromVoid, buildAbonoReceiptTextFromData, buildReceiptTextFromData,
} = await import('../src/context/StoreContext.jsx');

const nowIso = '2026-12-20T17:00:00.000Z';
const settings = { rateBcv: 100, rateParalelo: 125 };
const products = [
  { id: 'a', name: 'A', precioUnidadUsd: 5, costoUnidadUsd: 2, stockUnidades: 20 },
  { id: 'b', name: 'B', precioUnidadUsd: 3, unidadesPorCaja: 4, costoCajaUsd: 4, stockUnidades: 10 },
  {
    id: 'c', name: 'Dúo', precioUnidadUsd: 12, stockUnidades: 0, isCombo: true,
    comboItems: [{ productId: 'a', qty: 2 }, { productId: 'b', qty: 1 }],
  },
];
const sell = (payload = {}) => computeSaleDraft(
  { items: [{ productId: 'c', qty: 2 }], ...payload }, { products, nowIso, settings },
);
const stock = (draft) => draft.nextProducts.map((p) => p.stockUnidades);

test('Los folios simultáneos se distinguen de forma estable sin cambiar los ids', () => {
  const one = { ...sell().sale, id: 'one' };
  const two = { ...sell().sale, id: 'two' };
  for (const [a, b] of [[one, two], [two, one]]) {
    const merged = mergeDatasetsSmart('sales', [a], [b]);
    assert.equal(merged.find((s) => s.id === 'one').folio, 'V-0001');
    assert.equal(merged.find((s) => s.id === 'two').folio, 'V-0001-2');
    assert.deepEqual(mergeDatasetsSmart('sales', merged, merged), merged);
  }
});

test('Dos teléfonos abonan una misma nota sin duplicar el pago inicial', () => {
  const { sale } = sell({ paymentMethod: 'fiado', paidUsd: 4 });
  const a = applyDebtPaymentDraft(sale, { amountUsd: 7 }, { settings });
  const b = applyDebtPaymentDraft(sale, { amountUsd: 13 }, { settings });
  const [merged] = mergeDatasetsSmart('sales', [a], [b]);
  assert.equal(merged.payments.length, 3);
  assert.equal(merged.status, 'fiado_pagado');
  assert.equal(merged.balanceUsd, 0);
  assert.equal(merged.paidUsd, 24);
  assert.throws(() => applyDebtPaymentDraft(merged, { amountUsd: 1 }), /pagada/);
});

test('Stock de tres vías conserva también el precio remoto y las bajas', () => {
  const base = products.slice(0, 2);
  const a = [{ ...base[0], stockUnidades: 18, updatedAt: nowIso }, base[1]];
  const b = [{ ...base[0], stockUnidades: 17, precioUnidadUsd: 7 }];
  const merged = mergeDatasetsSmart('products', a, b, { baseRemoteData: base });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].stockUnidades, 15);
  assert.equal(merged[0].precioUnidadUsd, 7);
  assert.equal(mergeDatasetsSmart('products', a, b, {
    localMovements: [{ productId: 'a', id: 'mov1', deltaUnits: -2 }], serverMovements: [],
  })[0].stockUnidades, 15);
});

test('El cierre local sobrevive a una alta remota y se respeta el borrado explícito', () => {
  const a = [{ id: 'a' }, { id: 'c' }];
  const b = [{ id: 'b' }, { id: 'c' }];
  const result = mergeDatasetsSmart('closings', a, b, { deletedIds: ['c'] });
  assert.deepEqual(result, [{ id: 'a' }, { id: 'b' }]);
});

test('Los combos guardan composición y costo por unidad y la anulación repone el desglose vendido', () => {
  const draft = sell({ items: [{ productId: 'a', qty: 1 }, { productId: 'c', qty: 2 }] });
  assert.deepEqual(stock(draft), [15, 8, 0]);
  assert.deepEqual(draft.movements.map((m) => m.deltaUnits), [-1, -4, -2]);
  assert.equal(draft.movements[1].reason, 'Venta V-0001 (Combo Dúo)');
  const [simple, combo] = draft.sale.items;
  assert.equal('isCombo' in simple || 'comboBreakdown' in simple, false);
  assert.equal(combo.unitCostUsd, 5);
  assert.deepEqual(combo.comboBreakdown.map((p) => p.unitsDeducted), [4, 2]);
  const changed = draft.nextProducts.map((p) => p.isCombo ? { ...p, comboItems: [] } : p);
  const restored = restoreStockFromVoid(draft.sale, changed);
  assert.deepEqual(stock(restored), [20, 10, 0]);
  assert.equal(restored.restoredCount, 2);
});

test('Una venta no puede consumir dos veces el mismo stock disponible', () => {
  assert.throws(() => sell({ items: [{ productId: 'c', qty: 10 }, { productId: 'a', qty: 1 }] }), /disponible/);
  assert.equal(products[0].stockUnidades, 20);
});

test('La devolución de un combo prorratea el descuento y solo repone lo que queda al anular', () => {
  const draft = sell({ discountUsd: 2.4 });
  const partial = applyPartialReturnDraft(draft.sale, draft.nextProducts,
    { itemIndex: 0, returnQty: 1, reason: 'Cambio', nowIso });
  assert.equal(partial.sale.subtotalUsd, 12);
  assert.equal(partial.sale.discountUsd, 1.2);
  assert.equal(partial.sale.totalUsd, 10.8);
  assert.equal(partial.sale.totalBs, 1080);
  assert.equal(partial.sale.returns[0].refundUsd, 10.8);
  assert.deepEqual(stock(partial), [18, 9, 0]);
  assert.ok(partial.movements.every((m) => m.type === 'devolucion'));
  assert.deepEqual(stock(restoreStockFromVoid(partial.sale, partial.nextProducts)), [20, 10, 0]);
  const closed = buildCashClosing({ countedUsdCash: '10,80', countedBsCash: '0' },
    { sales: [partial.sale], nowIso, settings, activeRate: 100 });
  assert.equal(closed.diffUsdCash, 0);
  assert.equal(draft.sale.items[0].qty, 2);
});

test('Devolución de cajas en fiado reduce saldo, reintegra excesos y anula al agotar la nota', () => {
  const draft = sell({ items: [{ productId: 'b', mode: 'caja', qty: 2 }], paymentMethod: 'fiado', paidUsd: 14 });
  const args = { itemIndex: 0, returnQty: 1, nowIso };
  const partial = applyPartialReturnDraft(draft.sale, draft.nextProducts, args);
  assert.equal(partial.sale.status, 'fiado_pagado');
  assert.equal(partial.sale.paidUsd, 12);
  assert.equal(partial.sale.balanceDueUsd, 0);
  assert.equal(partial.returnRecord.refundUsd, 2);
  assert.equal(partial.movements[0].deltaUnits, 4);
  const full = applyPartialReturnDraft(partial.sale, partial.nextProducts, args);
  assert.equal(full.sale.status, 'anulada');
  assert.equal(full.sale.totalUsd, 0);
  assert.equal(full.sale.returns.length, 2);
  assert.equal(full.returnRecord.refundUsd, 12);
  assert.deepEqual(stock(full), [20, 10, 0]);
  assert.throws(() => applyPartialReturnDraft(full.sale, full.nextProducts, args));
  assert.equal(restoreStockFromVoid(full.sale, full.nextProducts), null);
});

test('Una devolución sin reintegro reduce deuda y rechaza índices y cantidades no válidos', () => {
  const draft = sell({ paymentMethod: 'fiado', paidUsd: 5 });
  const apply = (returnQty, itemIndex = 0) =>
    applyPartialReturnDraft(draft.sale, draft.nextProducts, { itemIndex, returnQty });
  for (const qty of [0, -1, 0.5, NaN, 3]) assert.throws(() => apply(qty));
  assert.throws(() => apply(1, 1));
  const result = apply(1);
  assert.equal(result.sale.balanceDueUsd, 7);
  assert.equal(result.sale.status, 'fiado_pendiente');
  assert.equal(result.returnRecord.refundUsd, 0);
});

test('El abono histórico conserva el saldo original, la cuenta y la referencia', () => {
  const { sale } = sell({ paymentMethod: 'fiado', customerName: 'Ana' });
  const first = applyDebtPaymentDraft(sale, {
    amountUsd: 3, method: 'pago_movil', accountId: 'pm_papa', ref: '8877',
  }, { settings, nowIso });
  const paid = applyDebtPaymentDraft(first, { amountUsd: 21 }, { settings, nowIso });
  const text = buildAbonoReceiptTextFromData(paid, paid.payments[0], settings, 125);
  for (const str of ['COMPROBANTE DE ABONO', 'V-0001', 'Ana', 'Papa', '8877', 'Bs. 300,00', 'Saldo restante: $21,00']) {
    assert.ok(text.includes(str), text);
  }
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
  assert.match(buildAbonoReceiptTextFromData(paid, paid.payments[1]), /PAGADO TOTALMENTE/);
});

test('El descuento exacto en Bs aparece en la nota aunque redondee a cero en USD', () => {
  const { sale } = sell({ discountBs: 0.33 });
  assert.equal(sale.totalBs, 2399.67);
  assert.match(buildReceiptTextFromData(sale), /Descuento: -Bs. 0,33/);
});

test('El colaborador puede cerrar caja y gestionar clientes, pero no borrar ni anular', () => {
  for (const action of [ACTIONS.CASH_CLOSE, ACTIONS.CUSTOMER_MANAGE]) {
    assert.ok(can('admin', action));
    assert.ok(can('collaborator', action));
    assert.equal(can('regular', action), false);
  }
  for (const action of [ACTIONS.SALE_VOID, ACTIONS.INVENTORY_DELETE, ACTIONS.INVENTORY_EDIT_PRICE, ACTIONS.SETTINGS_MANAGE]) {
    assert.equal(can('collaborator', action), false);
  }
});

test('Un reinicio conserva la base aunque el Kárdex ya esté sincronizado', () => {
  const local = sell({ items: [{ productId: 'a', qty: 2 }] });
  const remote = sell({ items: [{ productId: 'a', qty: 3 }] });
  const reconciled = mergeDatasetsSmart('products', local.nextProducts, remote.nextProducts, {
    baseRemoteData: products, localMovements: local.movements, serverMovements: local.movements,
    sentProducts: JSON.stringify(local.nextProducts),
  });
  assert.equal(reconciled[0].stockUnidades, 15);
  assert.equal(local.movements[0].saleId, local.sale.id);
});

test('Si se pierde el acuse y el segundo teléfono ya vendió sobre el nuevo stock, no se resta dos veces', () => {
  const a = sell({ items: [{ productId: 'a', qty: 2 }] });
  const b = computeSaleDraft({ items: [{ productId: 'a', qty: 3 }] }, {
    products: a.nextProducts, settings, nowIso, sales: [a.sale],
  });
  const recovered = mergeDatasetsSmart('products', a.nextProducts, b.nextProducts, {
    baseRemoteData: products, sentProducts: JSON.stringify(a.nextProducts),
  });
  assert.equal(recovered[0].stockUnidades, 15);
  const later = computeSaleDraft({ items: [{ productId: 'a', qty: 1 }] }, {
    products: a.nextProducts, settings, nowIso, sales: [a.sale],
  });
  assert.equal(mergeDatasetsSmart('products', later.nextProducts, b.nextProducts, {
    baseRemoteData: products, sentProducts: JSON.stringify(a.nextProducts),
  })[0].stockUnidades, 14);
});

test('El arqueo usa el importe en Bs del abono sin reconvertir centavos de dólar', () => {
  const { sale } = sell({ paymentMethod: 'fiado' });
  const updated = applyDebtPaymentDraft(sale, {
    amountUsd: 0.11, amountBs: 100, method: 'efectivo_bs',
  }, { settings: { rateBcv: 947.4028 }, nowIso });
  assert.equal(updated.payments[0].amountBs, 100);
  assert.equal(buildCashClosing({ countedUsdCash: 0, countedBsCash: 100 },
    { sales: [updated], nowIso }).diffBsCash, 0);
});

test('El vuelto mixto se descuenta en la moneda que indica el cajero', () => {
  const { sale } = sell({
    paymentMethod: 'mixto', changeCurrency: 'BS', changeUsd: 2, changeBs: 200,
    paymentSplits: [{ method: 'efectivo_usd', amountUsd: 20 }, { method: 'efectivo_bs', amountBs: 600 }],
  });
  const closing = buildCashClosing({ countedUsdCash: 20, countedBsCash: 400 },
    { sales: [sale], settings, nowIso, activeRate: 100 });
  assert.equal(closing.diffUsdCash, 0);
  assert.equal(closing.diffBsCash, 0);
});

test('Reimprimir un abono anterior a la actualización excluye los pagos posteriores', () => {
  const sale = {
    folio: 'V-0020', totalUsd: 15, paidUsd: 15, balanceDueUsd: 0,
    payments: [{ id: 'a', amountUsd: 4 }, { id: 'b', amountUsd: 11 }],
  };
  assert.ok(buildAbonoReceiptTextFromData(sale, sale.payments[0]).includes('Saldo restante: $11,00'));
  assert.ok(buildAbonoReceiptTextFromData(sale, sale.payments[1]).includes('PAGADO TOTALMENTE'));
});
