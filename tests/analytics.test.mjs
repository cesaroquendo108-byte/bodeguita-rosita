import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isInPeriod,
  computeCashDrawerBreakdown,
  computePeriodFinancialSummary,
  computeDailyTrendAndHours,
  computeProductAnalytics,
  computeCustomerAndDebtAnalytics,
  buildDailyCloseWhatsAppReport,
} from '../src/lib/analytics.js';
import { buildSalesExportData, exportSalesExcel } from '../src/lib/exportExcel.js';
import { round2 } from '../src/lib/rates.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function makeLocalIso(year, month1, day, hour = 12, minute = 0, second = 0) {
  return new Date(year, month1 - 1, day, hour, minute, second, 0).toISOString();
}

const DEFAULT_PM_SETTINGS = {
  businessName: 'Bodeguita Rosita',
  rateBcv: 940.77,
  rateParalelo: 1076.04,
  pagoMovilAccounts: [
    {
      id: 'pm_mama',
      label: 'Mama',
      bank: 'BDV',
      phone: '04122667936',
      cedula: '11165218',
      active: true,
    },
    {
      id: 'pm_papa',
      label: 'Papa',
      bank: 'BDV',
      phone: '04125656452',
      cedula: '6218460',
      active: true,
    },
    {
      id: 'pm_inactiva',
      label: 'Cuenta Vieja',
      bank: 'Banesco',
      phone: '04140000000',
      cedula: '9999999',
      active: false,
    },
  ],
};

test('isInPeriod filtra correctamente todo, hoy, 7d, mes y fechas invalidas/nulas', () => {
  const now = new Date(2026, 11, 18, 16, 30, 0, 0); // 18 Dic 2026 16:30 local

  assert.equal(isInPeriod(null, 'todo', now), true);
  assert.equal(isInPeriod('invalid', 'todo', now), true);
  assert.equal(isInPeriod(null, 'hoy', now), false);
  assert.equal(isInPeriod('', '7d', now), false);
  assert.equal(isInPeriod('fecha-mala', 'mes', now), false);

  const todayMorning = makeLocalIso(2026, 12, 18, 8, 15);
  const todayNight = makeLocalIso(2026, 12, 18, 22, 45);
  const yesterday = makeLocalIso(2026, 12, 17, 15, 0);
  const sixDaysAgoStart = makeLocalIso(2026, 12, 12, 0, 5);
  const sevenDaysAgo = makeLocalIso(2026, 12, 11, 18, 0);
  const sameMonthEarly = makeLocalIso(2026, 12, 1, 9, 0);
  const prevMonth = makeLocalIso(2026, 11, 30, 23, 59);
  const prevYearSameMonth = makeLocalIso(2025, 12, 18, 12, 0);

  assert.equal(isInPeriod(todayMorning, 'hoy', now), true);
  assert.equal(isInPeriod(todayNight, 'hoy', now), true);
  assert.equal(isInPeriod(yesterday, 'hoy', now), false);

  assert.equal(isInPeriod(todayMorning, '7d', now), true);
  assert.equal(isInPeriod(sixDaysAgoStart, '7d', now), true);
  assert.equal(isInPeriod(sevenDaysAgo, '7d', now), false);

  assert.equal(isInPeriod(sameMonthEarly, 'mes', now), true);
  assert.equal(isInPeriod(prevMonth, 'mes', now), false);
  assert.equal(isInPeriod(prevYearSameMonth, 'mes', now), false);
  assert.equal(isInPeriod('2026-12-18', 'hoy', now), true);
});

test('computeCashDrawerBreakdown desglosa Pago Movil (Mama, Papa, Sin especificar) en ventas directas, mixtas, abonos y rateSplit', () => {
  const now = new Date(2026, 11, 18, 16, 0, 0, 0);
  const sales = [
    // 1. Venta directa Pago Movil a Mama por accountId (BCV)
    {
      id: 's1',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 10, 0),
      paymentMethod: 'pago_movil',
      pagoMovilAccountId: 'pm_mama',
      rateMode: 'bcv',
      rateApplied: 940,
      totalUsd: 20,
      totalBs: 18800,
    },
    // 2. Venta mixta con split pago_movil a Papa por accountLabel + efectivo_usd (Paralelo)
    {
      id: 's2',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 12, 0),
      paymentMethod: 'mixto',
      rateMode: 'paralelo',
      rateApplied: 1080,
      totalUsd: 30,
      totalBs: 32400,
      paymentSplits: [
        {
          method: 'pago_movil',
          amountUsd: 10,
          amountBs: 10800,
          accountLabel: 'Papa',
        },
        {
          method: 'efectivo_usd',
          amountUsd: 20,
          amountBs: 21600,
        },
      ],
    },
    // 3. Fiado viejo con 2 abonos: uno hoy a Mama y uno ayer (fuera de 'hoy') + uno en efectivo hoy
    {
      id: 's3',
      status: 'fiado_pendiente',
      createdAt: makeLocalIso(2026, 12, 10, 14, 0),
      paymentMethod: 'fiado',
      rateMode: 'bcv',
      rateApplied: 940,
      totalUsd: 50,
      payments: [
        {
          id: 'p_old',
          createdAt: makeLocalIso(2026, 12, 17, 11, 0),
          method: 'pago_movil',
          accountId: 'pm_papa',
          amountUsd: 15,
          amountBs: 14100,
          rateApplied: 940,
        },
        {
          id: 'p_today_mama',
          createdAt: makeLocalIso(2026, 12, 18, 14, 30),
          method: 'pago_movil',
          pagoMovilAccountLabel: 'Mamá',
          amountUsd: 12,
          amountBs: 11280,
          rateApplied: 940,
        },
        {
          id: 'p_today_zelle',
          createdAt: makeLocalIso(2026, 12, 18, 15, 0),
          method: 'zelle',
          amountUsd: 8,
          amountBs: 7520,
          rateApplied: 940,
        },
      ],
    },
    // 4. Venta directa Pago Movil sin cuenta asignada (USDT -> paralelo)
    {
      id: 's4',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 15, 30),
      paymentMethod: 'pago_movil',
      rateMode: 'usdt',
      rateApplied: 1080,
      totalUsd: 5,
      totalBs: 5400,
    },
    // 5. Venta anulada no debe sumarse
    {
      id: 's5',
      status: 'anulada',
      createdAt: makeLocalIso(2026, 12, 18, 11, 0),
      paymentMethod: 'pago_movil',
      pagoMovilAccountId: 'pm_mama',
      rateMode: 'bcv',
      rateApplied: 940,
      totalUsd: 100,
      totalBs: 94000,
    },
  ];

  const drawer = computeCashDrawerBreakdown(sales, DEFAULT_PM_SETTINGS, 'hoy', 940, now);

  // Mixto debe ocultarse porque se descompuso en splits y mixto quedo en 0/0
  assert.equal(drawer.list.some((r) => r.id === 'mixto'), false);

  const pmRow = drawer.list.find((r) => r.id === 'pago_movil');
  const usdRow = drawer.list.find((r) => r.id === 'efectivo_usd');
  const zelleRow = drawer.list.find((r) => r.id === 'zelle');
  assert.equal(pmRow.usd, 47); // 20 + 10 + 12 + 5
  assert.equal(pmRow.bs, 46280); // 18800 + 10800 + 11280 + 5400
  assert.equal(pmRow.count, 4);
  assert.equal(usdRow.usd, 20);
  assert.equal(zelleRow.usd, 8);
  assert.equal(drawer.totalCollectedUsd, 75);
  assert.equal(drawer.totalCollectedBs, 75400);

  // Cuentas Pago Movil: Mama, Papa y al final Sin especificar (inactiva excluida)
  assert.equal(drawer.pagoMovilAccounts.length, 3);
  assert.equal(drawer.pagoMovilAccounts[0].id, 'pm_mama');
  assert.equal(drawer.pagoMovilAccounts[0].usd, 32); // 20 directa + 12 abono
  assert.equal(drawer.pagoMovilAccounts[0].bs, 30080);
  assert.equal(drawer.pagoMovilAccounts[0].count, 2);

  assert.equal(drawer.pagoMovilAccounts[1].id, 'pm_papa');
  assert.equal(drawer.pagoMovilAccounts[1].usd, 10); // 10 split mixto (el abono de ayer no entra en 'hoy')
  assert.equal(drawer.pagoMovilAccounts[1].bs, 10800);
  assert.equal(drawer.pagoMovilAccounts[1].count, 1);

  assert.equal(drawer.pagoMovilAccounts[2].id, 'unassigned');
  assert.equal(drawer.pagoMovilAccounts[2].label, 'Sin especificar');
  assert.equal(drawer.pagoMovilAccounts[2].usd, 5);
  assert.equal(drawer.pagoMovilAccounts[2].bs, 5400);
  assert.equal(drawer.pagoMovilAccounts[2].count, 1);

  // rateSplit incluye s1 (bcv 20) y s2+s4 (paralelo 30+5 = 35), s3 fuera de hoy, s5 anulada
  assert.equal(drawer.rateSplit.bcv.count, 1);
  assert.equal(drawer.rateSplit.bcv.usd, 20);
  assert.equal(drawer.rateSplit.bcv.bs, 18800);
  assert.equal(drawer.rateSplit.paralelo.count, 2);
  assert.equal(drawer.rateSplit.paralelo.usd, 35);
  assert.equal(drawer.rateSplit.paralelo.bs, 37800);
  assert.equal(drawer.rateSplit.weightedAvgRate, round2((18800 + 37800) / 55));
  assert.equal(drawer.rateSplit.bcvPct, round2((20 / 55) * 100));
  assert.equal(drawer.rateSplit.paraleloPct, round2(100 - drawer.rateSplit.bcvPct));

  // Sin ventas -> weightedAvgRate = activeRate
  const emptyDrawer = computeCashDrawerBreakdown([], DEFAULT_PM_SETTINGS, 'hoy', 955.5, now);
  assert.equal(emptyDrawer.rateSplit.weightedAvgRate, 955.5);
  assert.equal(emptyDrawer.rateSplit.bcvPct, 0);
  assert.equal(emptyDrawer.pagoMovilAccounts.length, 2); // solo Mama y Papa sin unassigned
});

test('computePeriodFinancialSummary calcula KPIs, fallback de costo, linea unidad vs caja y comparativas por periodo', () => {
  const now = new Date(2026, 11, 18, 15, 0, 0, 0);
  const products = [
    {
      id: 'p1',
      name: 'Vela 12u',
      unidadesPorCaja: 12,
      costoCajaUsd: 12, // costo unit = 1
      precioUnidadUsd: 2,
      stockUnidades: 24,
      activo: true,
    },
    {
      id: 'p2',
      name: 'Volcan 1u',
      unidadesPorCaja: 1,
      costoCajaUsd: 3,
      precioUnidadUsd: 6,
      stockUnidades: 10,
      activo: true,
    },
    {
      id: 'p_inactive',
      name: 'Descontinuado',
      unidadesPorCaja: 1,
      costoCajaUsd: 50,
      precioUnidadUsd: 100,
      stockUnidades: 5,
      activo: false,
    },
  ];

  const sales = [
    // Hoy: 1 venta con 1 caja de p1 (unitCostUsd explicito) + 2 uds de p2 (unitCostUsd: 0 -> fallback a producto)
    {
      id: 'hoy_1',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 10, 0),
      rateApplied: 940,
      totalUsd: 32,
      totalBs: 30080,
      items: [
        {
          productId: 'p1',
          mode: 'caja',
          qty: 1,
          unidadesPorCaja: 12,
          unitsDeducted: 12,
          unitCostUsd: 12,
          lineTotalUsd: 20,
        },
        {
          productId: 'p2',
          mode: 'unidad',
          qty: 2,
          unitCostUsd: 0,
          lineTotalUsd: 12,
        },
      ],
    },
    // Hoy: 1 venta unidad p1
    {
      id: 'hoy_2',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 14, 0),
      rateApplied: 940,
      totalUsd: 8,
      totalBs: 7520,
      items: [
        {
          productId: 'p1',
          mode: 'unidad',
          qty: 4,
          unitCostUsd: 1,
          lineTotalUsd: 8,
        },
      ],
    },
    // Ayer (para comparativa 'hoy')
    {
      id: 'ayer_1',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 17, 11, 0),
      rateApplied: 940,
      totalUsd: 20,
      totalBs: 18800,
      items: [{ productId: 'p2', mode: 'unidad', qty: 2, unitCostUsd: 3, lineTotalUsd: 20 }],
    },
    // Hace 10 dias (ventana [14d..7d] anterior para '7d')
    {
      id: 'prev7_1',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 8, 11, 0),
      rateApplied: 940,
      totalUsd: 50,
      items: [{ productId: 'p2', mode: 'unidad', qty: 5, unitCostUsd: 3, lineTotalUsd: 50 }],
    },
    // Mes anterior (Nov 2026)
    {
      id: 'nov_1',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 11, 20, 12, 0),
      rateApplied: 900,
      totalUsd: 100,
      items: [{ productId: 'p1', mode: 'caja', qty: 2, unitCostUsd: 12, lineTotalUsd: 100 }],
    },
  ];

  const expenses = [
    { id: 'e1', createdAt: makeLocalIso(2026, 12, 18, 9, 0), amountUsd: 5, amountBs: 4700 },
    { id: 'e2', createdAt: makeLocalIso(2026, 12, 17, 9, 0), amountUsd: 4, amountBs: 3760 },
  ];

  const openDebts = [
    { customerKey: 'id:c1', customerName: 'Luis', totalDueUsd: 18.5, sales: [] },
    { customerKey: 'id:c2', customerName: 'Ana', totalDueUsd: 6.5, sales: [] },
  ];

  const summaryHoy = computePeriodFinancialSummary(
    sales,
    expenses,
    products,
    openDebts,
    'hoy',
    940,
    now,
  );

  assert.equal(summaryHoy.txCount, 2);
  assert.equal(summaryHoy.salesUsd, 40);
  assert.equal(summaryHoy.salesBs, 37600);
  // cost: 12 + (2*3) + (4*1) = 22
  assert.equal(summaryHoy.costUsd, 22);
  assert.equal(summaryHoy.grossProfitUsd, 18);
  assert.equal(summaryHoy.grossMarginPct, 45);
  assert.equal(summaryHoy.expensesUsd, 5);
  assert.equal(summaryHoy.expensesBs, 4700);
  assert.equal(summaryHoy.netProfitUsd, 13);
  assert.equal(summaryHoy.totalPendingDebtUsd, 25);
  // inventario activo: p1 (24*1=24 costo, 24*2=48 retail) + p2 (10*3=30 costo, 10*6=60 retail)
  assert.equal(summaryHoy.invCostUsd, 54);
  assert.equal(summaryHoy.invRetailUsd, 108);
  assert.equal(summaryHoy.avgTicketUsd, 20);
  assert.equal(summaryHoy.avgItemsPerTicket, 3.5); // (1 + 2 + 4) / 2
  assert.equal(summaryHoy.unitsSoldCount, 18); // 12 + 2 + 4
  assert.equal(summaryHoy.unitLinesCount, 2);
  assert.equal(summaryHoy.boxLinesCount, 1);
  assert.equal(summaryHoy.unitRevenueUsd, 20);
  assert.equal(summaryHoy.boxRevenueUsd, 20);

  // Comparativa 'hoy' vs ayer (ayer: ventas 20, costo 6, gasto 4 -> neta 10)
  assert.equal(summaryHoy.comparison.hasPrevious, true);
  assert.equal(summaryHoy.comparison.previousLabel, 'vs ayer');
  assert.equal(summaryHoy.comparison.prevSalesUsd, 20);
  assert.equal(summaryHoy.comparison.prevNetProfitUsd, 10);
  assert.equal(summaryHoy.comparison.prevTxCount, 1);
  assert.equal(summaryHoy.comparison.salesDeltaPct, 100);
  assert.equal(summaryHoy.comparison.netDeltaPct, 30);

  // Comparativa '7d' vs ventana anterior
  const summary7d = computePeriodFinancialSummary(sales, expenses, products, openDebts, '7d', 940, now);
  assert.equal(summary7d.comparison.hasPrevious, true);
  assert.equal(summary7d.comparison.previousLabel, 'vs 7d ant.');
  assert.equal(summary7d.comparison.prevSalesUsd, 50);
  assert.equal(summary7d.comparison.prevNetProfitUsd, 35); // 50 - 15
  assert.equal(summary7d.salesUsd, 60); // hoy 40 + ayer 20

  // Comparativa 'mes' vs mes anterior
  const summaryMes = computePeriodFinancialSummary(sales, expenses, products, openDebts, 'mes', 940, now);
  assert.equal(summaryMes.comparison.hasPrevious, true);
  assert.equal(summaryMes.comparison.previousLabel, 'vs mes ant.');
  assert.equal(summaryMes.comparison.prevSalesUsd, 100);
  assert.equal(summaryMes.comparison.prevNetProfitUsd, 76); // 100 - 24

  // Comparativa 'todo'
  const summaryTodo = computePeriodFinancialSummary(sales, expenses, products, openDebts, 'todo', 940, now);
  assert.equal(summaryTodo.comparison.hasPrevious, false);
  assert.equal(summaryTodo.comparison.previousLabel, '');
  assert.equal(summaryTodo.comparison.salesDeltaPct, null);
  assert.equal(summaryTodo.comparison.netDeltaPct, null);

  // Division por cero cuando periodo previo no tiene ventas/utilidad
  const summaryNoPrev = computePeriodFinancialSummary(
    [sales[0]],
    [],
    products,
    [],
    'hoy',
    940,
    now,
  );
  assert.equal(summaryNoPrev.comparison.prevSalesUsd, 0);
  assert.equal(summaryNoPrev.comparison.salesDeltaPct, null);
  assert.equal(summaryNoPrev.comparison.netDeltaPct, null);
});

test('computeDailyTrendAndHours construye series de 7/14 dias, franjas horarias y hora pico', () => {
  const now = new Date(2026, 11, 18, 18, 0, 0, 0);
  const sales = [
    {
      id: 'd1',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 9, 30), // manana
      totalUsd: 10,
      items: [{ qty: 1, unitCostUsd: 4 }],
    },
    {
      id: 'd2',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 13, 15), // mediodia
      totalUsd: 20,
      items: [{ qty: 2, unitCostUsd: 5 }],
    },
    {
      id: 'd3',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 17, 10), // tarde
      totalUsd: 30,
      items: [{ qty: 1, unitCostUsd: 10 }],
    },
    {
      id: 'd4',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 17, 45), // tarde (hora pico: 17h con 2 ops)
      totalUsd: 15,
      items: [{ qty: 1, unitCostUsd: 5 }],
    },
    {
      id: 'd5',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 18, 21, 5), // noche
      totalUsd: 25,
      items: [{ qty: 1, unitCostUsd: 10 }],
    },
    {
      id: 'd_prev',
      status: 'pagada',
      createdAt: makeLocalIso(2026, 12, 14, 16, 0), // hace 4 dias (Lun 14)
      totalUsd: 60,
      items: [{ qty: 1, unitCostUsd: 20 }],
    },
  ];

  const trendHoy = computeDailyTrendAndHours(sales, 'hoy', 940, now);
  assert.equal(trendHoy.dailySeries.length, 7);
  assert.equal(trendHoy.dailySeries[0].dateKey, '2026-12-12');
  assert.equal(trendHoy.dailySeries[6].dateKey, '2026-12-18');
  assert.equal(trendHoy.dailySeries[6].shortLabel, 'Hoy');
  assert.equal(trendHoy.dailySeries[6].salesUsd, 100);
  assert.equal(trendHoy.dailySeries[6].costUsd, 39);
  assert.equal(trendHoy.dailySeries[6].profitUsd, 61);
  assert.equal(trendHoy.dailySeries[6].txCount, 5);
  assert.equal(trendHoy.dailySeries[2].shortLabel, 'Lun 14');
  assert.equal(trendHoy.dailySeries[2].salesUsd, 60);
  assert.equal(trendHoy.maxDailySalesUsd, 100);

  // Franjas horarias del periodo 'hoy'
  const manana = trendHoy.dayParts.find((p) => p.id === 'manana');
  const mediodia = trendHoy.dayParts.find((p) => p.id === 'mediodia');
  const tarde = trendHoy.dayParts.find((p) => p.id === 'tarde');
  const noche = trendHoy.dayParts.find((p) => p.id === 'noche');
  assert.equal(manana.rangeLabel, '06-11h');
  assert.equal(manana.txCount, 1);
  assert.equal(manana.pct, 10);
  assert.equal(mediodia.pct, 20);
  assert.equal(tarde.txCount, 2);
  assert.equal(tarde.salesUsd, 45);
  assert.equal(tarde.pct, 45);
  assert.equal(noche.pct, 25);

  assert.deepEqual(trendHoy.peakHour, {
    hour: 17,
    label: '17:00 - 17:59',
    txCount: 2,
    salesUsd: 45,
  });

  // Periodo 'mes' usa 14 dias
  const trendMes = computeDailyTrendAndHours(sales, 'mes', 940, now);
  assert.equal(trendMes.dailySeries.length, 14);
  assert.equal(trendMes.dailySeries[0].dateKey, '2026-12-05');

  const emptyTrend = computeDailyTrendAndHours([], 'hoy', 940, now);
  assert.equal(emptyTrend.peakHour, null);
  assert.equal(emptyTrend.maxDailySalesUsd, 0);
});

test('computeProductAnalytics diferencia top por ingreso vs rentabilidad y detecta productos sin rotacion', () => {
  const products = [
    {
      id: 'p_high_rev',
      name: 'Bateria Gigante',
      category: 'Torta',
      unidadesPorCaja: 1,
      costoCajaUsd: 90,
      precioUnidadUsd: 100, // margen 10%
      stockUnidades: 2,
      activo: true,
    },
    {
      id: 'p_high_prof',
      name: 'Bengalas Pack',
      category: 'Bengala',
      unidadesPorCaja: 10,
      costoCajaUsd: 10, // costo unit = 1
      precioUnidadUsd: 4,
      stockUnidades: 50,
      activo: true,
    },
    {
      id: 'p_stag_big',
      name: 'Mortero Estancado',
      category: 'Trueno',
      unidadesPorCaja: 1,
      costoCajaUsd: 25,
      precioUnidadUsd: 40,
      stockUnidades: 4, // costo estancado = 100
      activo: true,
    },
    {
      id: 'p_stag_small',
      name: 'Chispita Lenta',
      category: 'Chispero',
      unidadesPorCaja: 10,
      costoCajaUsd: 5, // costo unit = 0.5
      precioUnidadUsd: 1.5,
      stockUnidades: 10, // costo estancado = 5
      activo: true,
    },
    {
      id: 'p_zero_stock',
      name: 'Agotado',
      category: 'Otro',
      unidadesPorCaja: 1,
      costoCajaUsd: 10,
      precioUnidadUsd: 20,
      stockUnidades: 0,
      activo: true,
    },
    {
      id: 'p_inactive',
      name: 'Inactivo',
      category: 'Otro',
      unidadesPorCaja: 1,
      costoCajaUsd: 30,
      precioUnidadUsd: 50,
      stockUnidades: 5,
      activo: false,
    },
  ];

  const periodSales = [
    {
      id: 'sale_1',
      status: 'pagada',
      items: [
        {
          productId: 'p_high_rev',
          productName: 'Bateria Gigante',
          mode: 'unidad',
          qty: 1,
          unitsDeducted: 1,
          unitCostUsd: 90,
          lineTotalUsd: 100, // profit 10
        },
        {
          productId: 'p_high_prof',
          productName: 'Bengalas Pack',
          mode: 'caja',
          qty: 2,
          unidadesPorCaja: 10,
          unitsDeducted: 20,
          unitCostUsd: 10,
          lineTotalUsd: 80, // cost 20, profit 60
        },
      ],
    },
  ];

  const stats = computeProductAnalytics(periodSales, products, 940);

  assert.equal(stats.topByRevenue[0].id, 'p_high_rev');
  assert.equal(stats.topByRevenue[0].revenueUsd, 100);
  assert.equal(stats.topByRevenue[0].profitUsd, 10);
  assert.equal(stats.topByRevenue[0].marginPct, 10);

  assert.equal(stats.topByProfit[0].id, 'p_high_prof');
  assert.equal(stats.topByProfit[0].profitUsd, 60);
  assert.equal(stats.topByProfit[0].marginPct, 75);
  assert.equal(stats.topByProfit[0].boxUnits, 20);
  assert.equal(stats.topByProfit[0].singleUnits, 0);

  assert.equal(stats.stagnantProducts.length, 2);
  assert.equal(stats.stagnantProducts[0].id, 'p_stag_big');
  assert.equal(stats.stagnantProducts[0].stockCostUsd, 100);
  assert.equal(stats.stagnantProducts[0].stockRetailUsd, 160);
  assert.equal(stats.stagnantProducts[1].id, 'p_stag_small');
  assert.equal(stats.stagnantProducts[1].stockCostUsd, 5);
  assert.equal(stats.totalStagnantCostUsd, 105);
});

test('computeCustomerAndDebtAnalytics agrupa clientes frecuentes y calcula tramos de antiguedad de fiados', () => {
  const now = new Date(2026, 11, 18, 12, 0, 0, 0);
  const periodSales = [
    {
      id: 'c_s1',
      status: 'pagada',
      customerId: 'cus_1',
      customerName: 'Maria Lopez',
      customerPhone: '04141112233',
      totalUsd: 40,
      createdAt: makeLocalIso(2026, 12, 15, 10, 0),
    },
    {
      id: 'c_s2',
      status: 'pagada',
      customerId: 'cus_1',
      customerName: 'Maria Lopez',
      customerPhone: '04141112233',
      totalUsd: 20,
      createdAt: makeLocalIso(2026, 12, 18, 11, 0),
    },
    {
      id: 'c_s3',
      status: 'pagada',
      customerId: '',
      customerName: 'Cliente de contado',
      totalUsd: 15,
      createdAt: makeLocalIso(2026, 12, 18, 9, 0),
    },
    {
      id: 'c_s4',
      status: 'pagada',
      customerId: '',
      customerName: 'Cliente general',
      totalUsd: 10,
      createdAt: makeLocalIso(2026, 12, 18, 9, 30),
    },
    {
      id: 'c_s5',
      status: 'pagada',
      customerId: '',
      customerName: '',
      totalUsd: 5,
      createdAt: makeLocalIso(2026, 12, 18, 10, 0),
    },
  ];

  const openDebtsByCustomer = [
    {
      customerKey: 'id:cus_fresh',
      customerName: 'Pedro Diaz',
      customerPhone: '04120001111',
      totalDueUsd: 20,
      sales: [
        {
          folio: 'V-0010',
          balanceDueUsd: 20,
          createdAt: makeLocalIso(2026, 12, 16, 12, 0), // 2 dias
        },
      ],
    },
    {
      customerKey: 'id:cus_mixed',
      customerName: 'Carla Ruiz',
      customerPhone: '04149998877',
      totalDueUsd: 55,
      sales: [
        {
          folio: 'V-0005',
          balanceDueUsd: 15,
          createdAt: makeLocalIso(2026, 12, 13, 12, 0), // 5 dias -> warn
        },
        {
          folio: 'V-0002',
          balanceDueUsd: 40,
          createdAt: makeLocalIso(2026, 12, 6, 12, 0), // 12 dias -> overdue
        },
      ],
    },
  ];

  const res = computeCustomerAndDebtAnalytics(periodSales, openDebtsByCustomer, 940, now);

  assert.equal(res.namedSalesCount, 2);
  assert.equal(res.walkInSalesCount, 3);
  assert.equal(res.namedCustomerSharePct, 40);
  assert.equal(res.topCustomers.length, 1);
  assert.equal(res.topCustomers[0].name, 'Maria Lopez');
  assert.equal(res.topCustomers[0].visits, 2);
  assert.equal(res.topCustomers[0].totalUsd, 60);
  assert.equal(res.topCustomers[0].avgTicketUsd, 30);

  const fresh = res.debtAging.buckets.find((b) => b.id === 'fresh');
  const warn = res.debtAging.buckets.find((b) => b.id === 'warn');
  const overdue = res.debtAging.buckets.find((b) => b.id === 'overdue');
  assert.equal(fresh.count, 1);
  assert.equal(fresh.usd, 20);
  assert.equal(fresh.bs, round2(20 * 940));
  assert.equal(warn.count, 1);
  assert.equal(warn.usd, 15);
  assert.equal(overdue.count, 1);
  assert.equal(overdue.usd, 40);

  assert.equal(res.debtAging.oldestCustomers.length, 2);
  assert.equal(res.debtAging.oldestCustomers[0].customerName, 'Carla Ruiz');
  assert.equal(res.debtAging.oldestCustomers[0].maxAgeDays, 12);
  assert.equal(res.debtAging.oldestCustomers[1].maxAgeDays, 2);
});

test('buildDailyCloseWhatsAppReport genera texto limpio sin emojis ni palabras prohibidas y con desglose completo', () => {
  const now = new Date(2026, 11, 18, 19, 0, 0, 0);
  const report = buildDailyCloseWhatsAppReport({
    businessName: 'Bodeguita Rosita',
    periodLabel: 'Hoy',
    summary: {
      txCount: 4,
      salesUsd: 120,
      salesBs: 112892.4,
      avgTicketUsd: 30,
      grossProfitUsd: 48,
      grossMarginPct: 40,
      expensesUsd: 10,
      netProfitUsd: 38,
      totalPendingDebtUsd: 25,
    },
    drawer: {
      totalCollectedUsd: 120,
      list: [
        { id: 'efectivo_usd', label: 'Efectivo USD', usd: 50, bs: 47038.5, count: 2 },
        { id: 'pago_movil', label: 'Pago Movil', usd: 70, bs: 65853.9, count: 2 },
      ],
      pagoMovilAccounts: [
        { id: 'pm_mama', label: 'Mama', bank: 'BDV', usd: 45, bs: 42334.65, count: 1 },
        { id: 'pm_papa', label: 'Papa', bank: 'BDV', usd: 25, bs: 23519.25, count: 1 },
      ],
      rateSplit: {
        bcv: { count: 3, usd: 90, bs: 84669.3 },
        paralelo: { count: 1, usd: 30, bs: 32281.2 },
        weightedAvgRate: 974.59,
        bcvPct: 75,
        paraleloPct: 25,
      },
    },
    productStats: {
      topByRevenue: [{ name: 'Bateria 16 Tiros', revenueUsd: 60, units: 3 }],
    },
    lowStockCount: 3,
    zeroPriceCount: 1,
    activeRate: 940.77,
    now,
  });

  assert.ok(report.includes('BODEGUITA ROSITA'));
  assert.ok(report.includes('Hoy'));
  assert.ok(report.includes('Mama'));
  assert.ok(report.includes('Papa'));
  assert.ok(report.includes('BCV'));
  assert.ok(report.includes('Paralelo'));
  assert.ok(report.includes('Bateria 16 Tiros'));
  assert.ok(report.includes('3 stock bajo | 1 sin precio'));

  // Prohibido emojis, guiones largos/medios y palabras pomposas
  assert.equal(/\p{Extended_Pictographic}/u.test(report), false);
  assert.equal(/[\u2014\u2013]/.test(report), false);
  assert.equal(new RegExp('fidu' + 'ciari', 'i').test(report), false);
});

test('exportExcel.js mantiene import dinamico e incluye Cuenta Pago Movil, desglose por cuenta y ticket promedio', async () => {
  const excelPath = path.join(repoRoot, 'src', 'lib', 'exportExcel.js');
  const source = fs.readFileSync(excelPath, 'utf8');
  assert.doesNotMatch(source, /^\s*import\s+[^;]*['"]xlsx['"]/m);
  const dynamicMatches = source.match(/await\s+import\(\s*['"]xlsx['"]\s*\)/g) || [];
  assert.ok(dynamicMatches.length >= 2);

  const sales = [
    {
      id: 'sale_1',
      folio: 'V-0001',
      createdAt: '2026-12-18T12:00:00.000Z',
      customerName: 'Cliente A',
      paymentMethod: 'pago_movil',
      pagoMovilAccountId: 'pm_mama',
      pagoMovilAccountLabel: 'Mama',
      rateApplied: 940,
      totalUsd: 20,
      totalBs: 18800,
      items: [{ name: 'Vela', qty: 2, unitPriceUsd: 10, subtotalUsd: 20 }],
    },
    {
      id: 'sale_2',
      folio: 'V-0002',
      createdAt: '2026-12-18T14:00:00.000Z',
      customerName: 'Cliente B',
      paymentMethod: 'mixto',
      rateApplied: 940,
      totalUsd: 40,
      totalBs: 37600,
      paymentSplits: [
        { method: 'pago_movil', amountUsd: 15, amountBs: 14100, accountId: 'pm_papa' },
        { method: 'efectivo_usd', amountUsd: 25, amountBs: 23500 },
      ],
      items: [{ name: 'Torta', qty: 1, unitPriceUsd: 40, subtotalUsd: 40 }],
    },
  ];

  const data = buildSalesExportData(sales, [], DEFAULT_PM_SETTINGS);
  assert.ok(data.salesCols.includes('Cuenta Pago Movil'));
  assert.equal(data.salesRows[0]['Cuenta Pago Movil'], 'Mama');
  assert.equal(data.salesRows[1]['Cuenta Pago Movil'], 'Papa');

  const summaryMap = new Map(data.summaryRows.map((r) => [r.Indicador, r.Valor]));
  assert.equal(summaryMap.get('Ticket promedio ($)'), 30);
  assert.equal(summaryMap.get('Pago Movil - Mama ($)'), 20);
  assert.equal(summaryMap.get('Pago Movil - Papa ($)'), 15);
  assert.equal(summaryMap.get('Pago Movil - Mama (Ops)'), 1);
  assert.equal(summaryMap.get('Pago Movil - Papa (Ops)'), 1);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'piro-excel-'));
  const prevCwd = process.cwd();
  try {
    process.chdir(tmpDir);
    await exportSalesExcel(sales, [], DEFAULT_PM_SETTINGS);
    const files = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.xlsx'));
    assert.equal(files.length, 1);

    const xlsxMod = await import('xlsx');
    const XLSX = xlsxMod?.readFile ? xlsxMod : xlsxMod?.default || xlsxMod;
    const wb = XLSX.readFile(path.join(tmpDir, files[0]));
    assert.ok(wb.SheetNames.includes('Resumen'));
    assert.ok(wb.SheetNames.includes('Ventas'));
    const ventasSheet = XLSX.utils.sheet_to_json(wb.Sheets['Ventas']);
    assert.equal(ventasSheet[0]['Cuenta Pago Movil'], 'Mama');
    assert.equal(ventasSheet[1]['Cuenta Pago Movil'], 'Papa');
    const resumenSheet = XLSX.utils.sheet_to_json(wb.Sheets['Resumen']);
    assert.ok(resumenSheet.some((r) => r.Indicador === 'Ticket promedio ($)' && r.Valor === 30));
    assert.ok(resumenSheet.some((r) => r.Indicador === 'Pago Movil - Mama ($)' && r.Valor === 20));
  } finally {
    process.chdir(prevCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
