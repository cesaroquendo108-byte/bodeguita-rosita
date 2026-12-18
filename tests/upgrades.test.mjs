import test from 'node:test';
import assert from 'node:assert/strict';

import { currentCaracasDate, parseVeNumber } from '../src/lib/rates.js';
import { can, ACTIONS, ROLES } from '../src/lib/permissions.js';
import { matchesSearchQuery, normSearchText } from '../src/lib/search.js';
import { classifyPaymentReceipt } from '../src/lib/paymentProof.js';
import { sanitizeExcelCell, buildSalesExportData } from '../src/lib/exportExcel.js';

test('currentCaracasDate respeta America/Caracas (UTC-4) sin desfase nocturno', () => {
  const caracasNight = new Date('2026-12-19T01:30:00.000Z'); // 9:30 p.m. Caracas del 18 dic
  assert.equal(currentCaracasDate(caracasNight), '2026-12-18');
  assert.notEqual(currentCaracasDate(caracasNight), '2026-12-19');

  assert.equal(currentCaracasDate('2026-12-19T03:59:59.000Z'), '2026-12-18');
  assert.equal(currentCaracasDate('2026-12-19T04:00:00.000Z'), '2026-12-19');
});

test('parseVeNumber convierte formatos numericos venezolanos y estandar correctamente', () => {
  assert.equal(parseVeNumber('1.234,56'), 1234.56);
  assert.equal(parseVeNumber('45,8'), 45.8);
  assert.equal(parseVeNumber('Bs. 12.345,67'), 12345.67);
  assert.equal(parseVeNumber('99.50'), 99.5);
  assert.equal(parseVeNumber(250.75), 250.75);
  assert.equal(parseVeNumber('sin-numero', -1), -1);
});

test('can y ACTIONS aplican permisos por rol y bypass en modo demo', () => {
  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.SALE_CREATE), true);
  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.SALE_VOID), false);
  assert.equal(can(ROLES.ADMIN, ACTIONS.SALE_VOID), true);
  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.SALE_VOID, { isDemo: true }), true);

  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.EXPORT_EXCEL), false);
  assert.equal(can(ROLES.ADMIN, ACTIONS.EXPORT_EXCEL), true);
  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.EXPORT_EXCEL, { isDemo: true }), true);

  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.INVENTORY_COST), false);
  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.INVENTORY_EDIT_PRICE), false);
  assert.equal(can(ROLES.COLLABORATOR, ACTIONS.EXPENSE_DELETE), false);
  assert.equal(can(ROLES.REGULAR, ACTIONS.SALE_CREATE), false);
  assert.equal(can(ROLES.REGULAR, ACTIONS.SALE_CREATE, { isDemo: true }), true);
});

test('matchesSearchQuery normaliza tildes y resuelve sinonimos de pirotecnia', () => {
  assert.equal(normSearchText('  Volcán   Pirotécnico '), 'volcan pirotecnico');

  assert.equal(matchesSearchQuery('Volcán Pirotécnico', 'volcan'), true);
  assert.equal(matchesSearchQuery('Volcán Pirotécnico', 'fuente'), true);
  assert.equal(matchesSearchQuery('Torta 25 Tiros', 'bateria'), true);
  assert.equal(matchesSearchQuery(['Torta 25 Tiros', 'Show'], 'bombeador'), true);
  assert.equal(matchesSearchQuery('Bengala Dorada 10 uds', 'chispita'), true);
  assert.equal(matchesSearchQuery('Cohete Rojo', 'avion'), false);
  assert.equal(matchesSearchQuery('Cohete Rojo', ''), true);
});

test('classifyPaymentReceipt clasifica verified, amount_mismatch, manual_review y duplicate', () => {
  const verified = classifyPaymentReceipt({
    expectedBs: 4703.85,
    extractedBs: '4.703,85',
    reference: '889911',
    isDuplicateSha: false,
    isDuplicateRef: false,
    isReceipt: true,
  });
  assert.equal(verified.status, 'verified');

  const toleranceOk = classifyPaymentReceipt({
    expectedBs: 1000,
    extractedBs: '1.000,50',
    reference: '445566',
    isReceipt: true,
    tolerance: 1,
  });
  assert.equal(toleranceOk.status, 'verified');

  const mismatch = classifyPaymentReceipt({
    expectedBs: 4703.85,
    extractedBs: '4.500,00',
    reference: '889911',
    isReceipt: true,
  });
  assert.equal(mismatch.status, 'amount_mismatch');

  const notReceipt = classifyPaymentReceipt({
    expectedBs: 4703.85,
    extractedBs: '4.703,85',
    reference: '889911',
    isReceipt: false,
  });
  assert.equal(notReceipt.status, 'manual_review');

  const missingAmount = classifyPaymentReceipt({
    expectedBs: 4703.85,
    extractedBs: null,
    reference: '889911',
    isReceipt: true,
  });
  assert.equal(missingAmount.status, 'manual_review');

  const shortRef = classifyPaymentReceipt({
    expectedBs: 4703.85,
    extractedBs: '4.703,85',
    reference: '12',
    isReceipt: true,
  });
  assert.equal(shortRef.status, 'manual_review');

  const dupSha = classifyPaymentReceipt({
    expectedBs: 4703.85,
    extractedBs: '4.703,85',
    reference: '889911',
    isDuplicateSha: true,
  });
  assert.equal(dupSha.status, 'duplicate');

  const dupRef = classifyPaymentReceipt({
    expectedBs: 4703.85,
    extractedBs: '4.703,85',
    reference: '889911',
    isDuplicateRef: true,
  });
  assert.equal(dupRef.status, 'duplicate');
});

test('sanitizeExcelCell neutraliza formulas peligrosas sin alterar numeros ni texto normal', () => {
  assert.equal(sanitizeExcelCell('=1+1'), "'=1+1");
  assert.equal(sanitizeExcelCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(sanitizeExcelCell('-2+3'), "'-2+3");
  assert.equal(sanitizeExcelCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeExcelCell('  =HYPERLINK("http://x")'), "'  =HYPERLINK(\"http://x\")");

  assert.equal(sanitizeExcelCell(123.45), 123.45);
  assert.equal(sanitizeExcelCell('-12.50'), '-12.50');
  assert.equal(sanitizeExcelCell('Cliente Normal'), 'Cliente Normal');
  assert.equal(sanitizeExcelCell(null), '');

  const exportData = buildSalesExportData(
    [
      {
        id: 'v1',
        folio: 'V-001',
        customerName: '=CMD|calc',
        notes: '+A1',
        status: 'pagada',
        paymentMethod: 'efectivo_usd',
        totalUsd: 10,
        rateApplied: 900,
        items: [{ name: '=2+2', qty: 1, unitPriceUsd: 10, subtotalUsd: 10 }],
      },
    ],
    [],
    { businessName: '=Bodeguita' },
  );
  assert.equal(exportData.salesRows[0].Cliente, "'=CMD|calc");
  assert.equal(exportData.salesRows[0].Notas, "'+A1");
  assert.equal(exportData.detailRows[0].Producto, "'=2+2");
  assert.equal(exportData.summaryRows[0].Valor, "'=Bodeguita");
});
