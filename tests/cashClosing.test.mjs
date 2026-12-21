import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCashClosing } from '../src/lib/cashClosing.js';

const nowIso = '2026-12-21T02:00:00Z'; // 20 de diciembre, 22:00 en Caracas
const yesterday = '2026-12-20T03:59:59Z';
const settings = {
  pagoMovilAccounts: [
    { id: 'm', label: 'Mama' },
    { id: 'p', label: 'Papa' },
  ],
};
const emptyCount = { countedUsdCash: '0', countedBsCash: '0' };
const context = { nowIso, settings, activeRate: 100, user: { name: 'Operador' } };

test('Arqueo diario de Caracas suma abonos, descuenta gastos en efectivo y separa cobros digitales', () => {
  const sales = [
    { paymentMethod: 'efectivo_usd', totalUsd: 10, receivedUsd: 20, changeUsd: 10, createdAt: nowIso },
    { paymentMethod: 'efectivo_usd', totalUsd: 900, createdAt: yesterday },
    { paymentMethod: 'efectivo_usd', totalUsd: 100, createdAt: nowIso, status: 'anulada' },
    {
      paymentMethod: 'mixto', totalUsd: 20, createdAt: nowIso, changeUsd: 2, changeBs: 200,
      paymentSplits: [
        { method: 'efectivo_bs', amountBs: 1200 },
        { method: 'pago_movil', accountId: 'm', amountBs: 500 },
        { method: 'punto', amountBs: 500 },
      ],
    },
    {
      paymentMethod: 'fiado', totalUsd: 90, createdAt: yesterday,
      payments: [
        { method: 'efectivo_usd', amountUsd: 10, createdAt: yesterday },
        { method: 'efectivo_usd', amountUsd: 5, createdAt: nowIso },
        { method: 'pago_movil', accountId: 'p', amountUsd: 10, createdAt: nowIso },
        { method: 'zelle', amountUsd: 7, createdAt: nowIso },
      ],
    },
  ];
  const expenses = [
    { method: 'efectivo_usd', amountUsd: 3, amountBs: 300, createdAt: nowIso },
    { method: 'efectivo_bs', amountBs: 100, amountUsd: 1, createdAt: nowIso },
    { method: 'efectivo_usd', amountUsd: 4, createdAt: yesterday },
    { method: 'zelle', amountUsd: 20, createdAt: nowIso },
  ];
  const closing = buildCashClosing({
    openingUsdCash: '2,50', countedUsdCash: '14.75',
    openingBsCash: '1.000,50', countedBsCash: '1.900,49',
  }, { ...context, sales, expenses });
  assert.equal(closing.dateKey, '2026-12-20');
  assert.equal(closing.closedByName, 'Operador');
  assert.equal(closing.txCount, 2);
  assert.equal(closing.totalSalesUsd, 30);
  assert.equal(closing.totalCollectedUsd, 52);
  assert.equal(closing.expectedUsdCash, 14.5);
  assert.equal(closing.diffUsdCash, 0.25);
  assert.equal(closing.expectedBsCash, 1900.5);
  assert.equal(closing.diffBsCash, -0.01);
  assert.equal(closing.totalDigitalUsd, 27);
  assert.deepEqual(closing.pagoMovilByAccount.map((acc) => acc.bs), [500, 1000]);
  assert.equal(closing.puntoBs, 500);
  assert.equal(closing.zelleUsd, 7);
});

test('Los reintegros usan fecha y método propios sin duplicar la rebaja de la venta', () => {
  const sales = [
    {
      paymentMethod: 'efectivo_usd', totalUsd: 15, paidUsd: 15, createdAt: nowIso,
      returns: [{ amountUsd: 5, refundUsd: 5, refundMethod: 'efectivo_bs', createdAt: nowIso }],
    },
    {
      paymentMethod: 'fiado', totalUsd: 20, createdAt: yesterday,
      payments: [{ method: 'efectivo_usd', amountUsd: 22, createdAt: yesterday }],
      returns: [{ amountUsd: 5, refundUsd: 2, refundMethod: 'efectivo_usd', createdAt: nowIso }],
    },
    {
      paymentMethod: 'mixto', totalUsd: 15, createdAt: nowIso,
      paymentSplits: [{ method: 'zelle', amountUsd: 20 }],
      returns: [{ amountUsd: 5, refundUsd: 5, refundMethod: 'efectivo_usd', createdAt: nowIso }],
    },
    {
      paymentMethod: 'pago_movil', totalUsd: 0, createdAt: yesterday,
      status: 'anulada', cancelledByReturn: true,
      returns: [{ amountUsd: 8, refundUsd: 8, refundMethod: 'pago_movil', accountId: 'p', createdAt: nowIso }],
    },
    {
      paymentMethod: 'pago_movil', pagoMovilAccountId: 'm', totalUsd: 0, createdAt: nowIso,
      status: 'anulada', cancelledByReturn: true,
      returns: [{ amountUsd: 5, refundUsd: 5, refundMethod: 'pago_movil', accountId: 'm', createdAt: nowIso }],
    },
  ];
  const closing = buildCashClosing(emptyCount, { ...context, sales });
  assert.equal(closing.txCount, 2);
  assert.equal(closing.totalSalesUsd, 30);
  assert.equal(closing.expectedUsdCash, 13);
  assert.equal(closing.expectedBsCash, -500);
  assert.equal(closing.totalCollectedUsd, 20);
  assert.equal(closing.totalDigitalUsd, 12);
  assert.deepEqual(closing.pagoMovilByAccount.map((acc) => acc.usd), [0, -8]);
});

test('El arqueo rechaza montos inválidos y un día distinto al que el operador revisó', () => {
  for (const invalid of ['-2', 'mil', '1..23', '2,4,5', '', NaN, Infinity, null]) {
    assert.throws(() => buildCashClosing({ ...emptyCount, countedBsCash: invalid }, context), /montos/);
  }
  assert.throws(() => buildCashClosing({ ...emptyCount, dateKey: '2026-12-19' }, context), /Cambió el día/);
  assert.equal(buildCashClosing(emptyCount, context).diffBsCash, 0);
  assert.equal(buildCashClosing({ ...emptyCount, countedBsCash: '3.500' }, context).countedBsCash, 3500);
});
