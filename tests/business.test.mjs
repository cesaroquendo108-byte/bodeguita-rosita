import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

import { INITIAL_CATALOG } from '../src/data/catalogSeed.js';
import { round2, usdToBs, bsToUsd } from '../src/lib/rates.js';
import pb, {
  requestPasswordReset,
  uploadProductMedia,
} from '../src/lib/pocketbase.js';
import { exportCatalogExcel, exportSalesExcel } from '../src/lib/exportExcel.js';

const {
  DEFAULT_SETTINGS,
  normalizeSettings,
  computeSaleDraft,
  applyDebtPaymentDraft,
  restoreStockFromVoid,
  buildReceiptTextFromData,
  buildDebtReminderTextFromData,
} = await import('../src/context/StoreContext.jsx');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

test('INITIAL_CATALOG tiene 33 entradas validas con fotos reales y foto #7 dividida correctamente', () => {
  assert.equal(INITIAL_CATALOG.length, 33);

  const ids = new Set();
  for (const item of INITIAL_CATALOG) {
    assert.ok(item.id && typeof item.id === 'string', 'Falta id en producto');
    assert.ok(!ids.has(item.id), `ID duplicado: ${item.id}`);
    ids.add(item.id);

    assert.ok(item.name && typeof item.name === 'string', `Falta name en ${item.id}`);
    assert.ok(
      typeof item.foto === 'string' && item.foto.startsWith('/fotos/'),
      `Ruta de foto invalida en ${item.id}: ${item.foto}`,
    );

    const relFoto = item.foto.replace(/^\/+/, '');
    const fullFotoPath = path.join(repoRoot, 'public', relFoto);
    assert.ok(fs.existsSync(fullFotoPath), `No existe la foto en disco: ${fullFotoPath}`);
    assert.ok(fs.statSync(fullFotoPath).size > 0, `Foto vacia en disco: ${fullFotoPath}`);
  }

  const pir07a = INITIAL_CATALOG.find((p) => p.id === 'pir_07a');
  const pir07b = INITIAL_CATALOG.find((p) => p.id === 'pir_07b');
  assert.ok(pir07a, 'Debe existir pir_07a');
  assert.ok(pir07b, 'Debe existir pir_07b');
  assert.equal(pir07a.indexFoto, 7);
  assert.equal(pir07b.indexFoto, 7);
  assert.equal(pir07a.foto, '/fotos/07-cohetico-llanero-mini-titani.jpeg');
  assert.equal(pir07b.foto, '/fotos/07-cohetico-llanero-mini-titani.jpeg');
  assert.equal(pir07a.unidadesPorCaja, 6);
  assert.equal(pir07a.stockUnidades, 6);
  assert.equal(pir07b.unidadesPorCaja, 1);
  assert.equal(pir07b.stockUnidades, 1);
});

test('round2, usdToBs y bsToUsd calculan conversiones con precision de 2 decimales', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(12.345), 12.35);
  assert.equal(round2(19.999), 20);
  assert.equal(round2(-0), 0);
  assert.equal(round2(Number.NaN), 0);
  assert.equal(round2('abc'), 0);

  assert.equal(usdToBs(10, 940.77), 9407.7);
  assert.equal(usdToBs(12.34, 1076.04), 13278.33);
  assert.equal(usdToBs(10, 0), 0);
  assert.equal(usdToBs('bad', 940.77), 0);

  assert.equal(bsToUsd(9407.7, 940.77), 10);
  assert.equal(bsToUsd(13278.33, 1076.04), 12.34);
  assert.equal(bsToUsd(500, -1), 0);
  assert.equal(bsToUsd(null, 940.77), 0);
});

test('computeSaleDraft calcula unidad vs caja, deduce stock exacto, BCV vs Paralelo y pago mixto', () => {
  const products = [
    {
      id: 'p_unit_box',
      name: 'Vela Prueba 12u',
      category: 'Vela Romana',
      unidadesPorCaja: 12,
      precioUnidadUsd: 2.5,
      precioCajaUsd: 24,
      costoCajaUsd: 12,
      stockUnidades: 50,
    },
    {
      id: 'p_box_only',
      name: 'Fuente 6 Conos',
      category: 'Volcan / Fuente',
      unidadesPorCaja: 6,
      precioUnidadUsd: 2,
      precioCajaUsd: 12,
      costoCajaUsd: 6,
      stockUnidades: 20,
    },
  ];
  const settings = {
    ...DEFAULT_SETTINGS,
    rateBcv: 940.77,
    rateParalelo: 1076.04,
  };

  // Venta BCV mezclando unidad y caja + pago mixto
  const draftBcv = computeSaleDraft(
    {
      items: [
        { productId: 'p_unit_box', mode: 'unidad', qty: 3 },
        { productId: 'p_box_only', mode: 'caja', qty: 2 },
      ],
      rateMode: 'bcv',
      paymentMethod: 'mixto',
      paymentRef: '',
      paymentSplits: [
        {
          method: 'pago_movil',
          amountUsd: 10.126,
          amountBs: 0,
          rateApplied: 940.77,
          ref: ' 445566 ',
        },
        {
          method: 'efectivo_usd',
          amountUsd: 21.374,
          amountBs: 20108.055,
          rateApplied: 940.77,
          ref: '',
        },
      ],
    },
    { products, sales: [], settings, nowIso: '2026-12-18T16:00:00.000Z' },
  );

  assert.equal(draftBcv.sale.folio, 'V-0001');
  assert.equal(draftBcv.sale.subtotalUsd, 31.5);
  assert.equal(draftBcv.sale.totalUsd, 31.5);
  assert.equal(draftBcv.sale.rateMode, 'bcv');
  assert.equal(draftBcv.sale.rateApplied, 940.77);
  assert.equal(draftBcv.sale.totalBs, round2(31.5 * 940.77));

  // Deduccion exacta de inventario: 3 uds de p_unit_box (50 -> 47) y 2 cajas x 6 = 12 uds de p_box_only (20 -> 8)
  const p1After = draftBcv.nextProducts.find((p) => p.id === 'p_unit_box');
  const p2After = draftBcv.nextProducts.find((p) => p.id === 'p_box_only');
  assert.equal(p1After.stockUnidades, 47);
  assert.equal(p2After.stockUnidades, 8);
  assert.equal(draftBcv.movements.length, 2);
  assert.equal(draftBcv.movements[0].deltaUnits, -3);
  assert.equal(draftBcv.movements[1].deltaUnits, -12);

  // Normalizacion de paymentSplits y resumen de paymentRef
  assert.equal(draftBcv.sale.paymentSplits.length, 2);
  assert.deepEqual(draftBcv.sale.paymentSplits[0], {
    method: 'pago_movil',
    amountUsd: 10.13,
    amountBs: round2(10.13 * 940.77),
    rateApplied: 940.77,
    ref: '445566',
  });
  assert.deepEqual(draftBcv.sale.paymentSplits[1], {
    method: 'efectivo_usd',
    amountUsd: 21.37,
    amountBs: 20108.06,
    rateApplied: 940.77,
    ref: '',
  });
  assert.equal(draftBcv.sale.paymentRef, 'Pago Movil: 445566');
  assert.equal(draftBcv.sale.reference, 'Pago Movil: 445566');

  // Calculo con tasa Paralelo
  const draftPar = computeSaleDraft(
    {
      items: [{ productId: 'p_unit_box', mode: 'caja', qty: 1 }],
      rateMode: 'paralelo',
      paymentMethod: 'efectivo_usd',
    },
    { products, sales: [draftBcv.sale], settings },
  );
  assert.equal(draftPar.sale.folio, 'V-0002');
  assert.equal(draftPar.sale.totalUsd, 24);
  assert.equal(draftPar.sale.rateMode, 'paralelo');
  assert.equal(draftPar.sale.rateApplied, 1076.04);
  assert.equal(draftPar.sale.totalBs, round2(24 * 1076.04));
});

test('applyDebtPaymentDraft registra abonos parciales en fiado y cierra a fiado_pagado al llegar a 0', () => {
  const products = [
    {
      id: 'p_1',
      name: 'Producto Fiado',
      unidadesPorCaja: 1,
      precioUnidadUsd: 25,
      stockUnidades: 10,
    },
  ];
  const settings = { ...DEFAULT_SETTINGS, rateBcv: 940.77 };

  const draft = computeSaleDraft(
    {
      items: [{ productId: 'p_1', mode: 'unidad', qty: 2 }],
      paymentMethod: 'fiado',
      paidUsd: 10,
      customerName: 'Juan Perez',
      customerPhone: '04141234567',
    },
    { products, sales: [], settings },
  );

  assert.equal(draft.sale.status, 'fiado_pendiente');
  assert.equal(draft.sale.totalUsd, 50);
  assert.equal(draft.sale.paidUsd, 10);
  assert.equal(draft.sale.balanceDueUsd, 40);
  assert.equal(draft.sale.payments.length, 1);

  const afterAbono1 = applyDebtPaymentDraft(
    draft.sale,
    { amountUsd: 15, method: 'pago_movil', ref: '7788' },
    { settings },
  );
  assert.equal(afterAbono1.status, 'fiado_pendiente');
  assert.equal(afterAbono1.paidUsd, 25);
  assert.equal(afterAbono1.balanceDueUsd, 25);
  assert.equal(afterAbono1.payments.length, 2);

  const afterAbono2 = applyDebtPaymentDraft(
    afterAbono1,
    { amountUsd: 10, method: 'efectivo_usd' },
    { settings },
  );
  assert.equal(afterAbono2.status, 'fiado_pendiente');
  assert.equal(afterAbono2.paidUsd, 35);
  assert.equal(afterAbono2.balanceDueUsd, 15);
  assert.equal(afterAbono2.payments.length, 3);

  // Abono final (incluso con exceso, debe topar al saldo y cerrar a fiado_pagado)
  const afterFinal = applyDebtPaymentDraft(
    afterAbono2,
    { amountUsd: 20, method: 'pago_movil', ref: '9900' },
    { settings },
  );
  assert.equal(afterFinal.status, 'fiado_pagado');
  assert.equal(afterFinal.paidUsd, 50);
  assert.equal(afterFinal.balanceDueUsd, 0);
  assert.equal(afterFinal.balanceUsd, 0);
  assert.equal(afterFinal.payments.length, 4);
  assert.equal(afterFinal.payments[3].amountUsd, 15);
});

test('restoreStockFromVoid devuelve exactamente las unidades vendidas al anular venta', () => {
  const products = [
    {
      id: 'p_a',
      name: 'Cohete A',
      unidadesPorCaja: 6,
      precioUnidadUsd: 2,
      precioCajaUsd: 10,
      stockUnidades: 30,
    },
    {
      id: 'p_b',
      name: 'Bengala B',
      unidadesPorCaja: 1,
      precioUnidadUsd: 5,
      stockUnidades: 14,
    },
  ];

  const draft = computeSaleDraft(
    {
      items: [
        { productId: 'p_a', mode: 'caja', qty: 2 },
        { productId: 'p_b', mode: 'unidad', qty: 4 },
      ],
      paymentMethod: 'efectivo_usd',
    },
    { products, sales: [] },
  );

  assert.equal(draft.nextProducts.find((p) => p.id === 'p_a').stockUnidades, 18);
  assert.equal(draft.nextProducts.find((p) => p.id === 'p_b').stockUnidades, 10);

  const voidResult = restoreStockFromVoid(draft.sale, draft.nextProducts, {
    reason: 'Cliente cancelo',
  });
  assert.ok(voidResult);
  assert.equal(voidResult.sale.status, 'anulada');
  assert.equal(voidResult.sale.cancelReason, 'Cliente cancelo');
  assert.equal(voidResult.restoredCount, 2);
  assert.equal(voidResult.nextProducts.find((p) => p.id === 'p_a').stockUnidades, 30);
  assert.equal(voidResult.nextProducts.find((p) => p.id === 'p_b').stockUnidades, 14);
  assert.equal(voidResult.movements.length, 2);
  assert.equal(voidResult.movements[0].type, 'anulacion');
  assert.equal(voidResult.movements[0].deltaUnits, 12);
  assert.equal(voidResult.movements[1].deltaUnits, 4);

  // Anular por segunda vez no duplica restauracion
  assert.equal(restoreStockFromVoid(voidResult.sale, voidResult.nextProducts), null);
});

test('exportExcel.js importa xlsx de forma dinamica y no estatica al tope del archivo', () => {
  const excelPath = path.join(repoRoot, 'src', 'lib', 'exportExcel.js');
  const source = fs.readFileSync(excelPath, 'utf8');

  assert.doesNotMatch(
    source,
    /^\s*import\s+[^;]*['"]xlsx['"]/m,
    'No debe existir import estatico de xlsx al tope de exportExcel.js',
  );
  const dynamicMatches = source.match(/await\s+import\(\s*['"]xlsx['"]\s*\)/g) || [];
  assert.ok(
    dynamicMatches.length >= 2,
    'exportCatalogExcel y exportSalesExcel deben importar xlsx dinamicamente',
  );
  assert.equal(exportCatalogExcel.constructor.name, 'AsyncFunction');
  assert.equal(exportSalesExcel.constructor.name, 'AsyncFunction');
});

test('normalizeSettings, recibo/recordatorio Pago Movil (Mama y Papa) sin emojis y helpers de pocketbase', async () => {
  const defaultSettings = normalizeSettings({});
  assert.equal(defaultSettings.businessName, 'Bodeguita Rosita');
  assert.equal(defaultSettings.pagoMovilAccounts.length, 2);
  assert.equal(defaultSettings.pagoMovilAccounts[0].phone, '04122667936');
  assert.equal(defaultSettings.pagoMovilAccounts[0].cedula, '11165218');
  assert.equal(defaultSettings.pagoMovilAccounts[1].phone, '04125656452');
  assert.equal(defaultSettings.pagoMovilAccounts[1].cedula, '6218460');

  const settings = normalizeSettings({
    businessName: 'Bodeguita Rosita',
    whatsappFooter: 'Vuelva pronto.',
  });

  const saleBase = {
    id: 'sale_1',
    folio: 'V-0010',
    items: [{ productId: 'pir_01', name: 'SKY LANTERN', mode: 'unidad', qty: 1, lineTotalUsd: 5 }],
    subtotalUsd: 5,
    discountUsd: 0,
    totalUsd: 5,
    rateMode: 'bcv',
    rateApplied: 940.77,
    totalBs: 4703.85,
    paymentMethod: 'pago_movil',
    paymentRef: '1122',
    paidUsd: 5,
    balanceDueUsd: 0,
    createdAt: '2026-12-18T16:00:00.000Z',
  };

  const receiptPm = buildReceiptTextFromData(saleBase, settings, 940.77);
  const pmIdx = receiptPm.indexOf('- Mama: BDV | Tel 04122667936 | CI 11165218');
  const papaIdx = receiptPm.indexOf('- Papa: BDV | Tel 04125656452 | CI 6218460');
  const footerIdx = receiptPm.indexOf('Vuelva pronto.');
  assert.ok(pmIdx > -1 && papaIdx > pmIdx, 'Debe incluir los datos de Pago Movil de Mama y Papa');
  assert.ok(footerIdx > papaIdx, 'Los datos de Pago Movil deben ir antes del whatsappFooter');

  const receiptCash = buildReceiptTextFromData(
    { ...saleBase, paymentMethod: 'efectivo_usd' },
    settings,
    940.77,
  );
  assert.equal(receiptCash.includes('Datos Pago Movil:'), false);

  const reminder = buildDebtReminderTextFromData(
    {
      customerName: 'Maria Lopez',
      sales: [{ folio: 'V-0010', balanceDueUsd: 10, createdAt: '2026-12-18T16:00:00.000Z' }],
    },
    settings,
    940.77,
  );
  assert.ok(
    reminder.includes('- Mama: BDV | Tel 04122667936 | CI 11165218') &&
      reminder.includes('- Papa: BDV | Tel 04125656452 | CI 6218460'),
    'El recordatorio de fiado debe incluir los datos de Pago Movil de Mama y Papa',
  );

  assert.equal(typeof requestPasswordReset, 'function');
  assert.equal(typeof uploadProductMedia, 'function');
  pb.authStore.clear();
  await assert.rejects(
    () => uploadProductMedia(new Blob(['test'], { type: 'image/jpeg' }), 'pir_01'),
    /sesi[oó]n/i,
  );
});
