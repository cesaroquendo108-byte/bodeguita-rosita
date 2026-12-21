import { computeCashDrawerBreakdown } from './analytics.js';
import { currentCaracasDate, parseVeNumber, round2 } from './rates.js';

export function parseClosingAmount(value) {
  let text = value;
  if (typeof value === 'string') {
    text = value.trim();
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(text)) {
      text = text.replace(/\./g, '');
    } else if (!/^(?:\d+|\d*[.,]\d{1,2})$/.test(text)) {
      return NaN;
    }
  }
  const amount = parseVeNumber(text, NaN);
  return amount >= 0 && amount <= Number.MAX_SAFE_INTEGER / 100 ? round2(amount) : NaN;
}

export function computeClosingTotals({
  sales = [], expenses = [], settings = {}, activeRate = 0, nowIso = new Date().toISOString(),
}) {
  const dateKey = currentCaracasDate(nowIso);
  const inDay = (date) => {
    if (!date) return false;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date === dateKey;
    const stamp = new Date(date);
    return Number.isFinite(stamp.getTime()) && currentCaracasDate(stamp) === dateKey;
  };
  const drawer = computeCashDrawerBreakdown(sales, settings, 'hoy', activeRate, nowIso, inDay);
  const byMethod = Object.fromEntries(drawer.list.map((row) => [row.id, row]));
  const { bcv, paralelo } = drawer.rateSplit;
  let expensesUsdCash = 0;
  let expensesBsCash = 0;
  for (const expense of expenses) {
    if (!inDay(expense?.createdAt || expense?.date || expense?.fecha)) continue;
    if (expense.method === 'efectivo_usd') expensesUsdCash += Number(expense.amountUsd || 0);
    if (expense.method === 'efectivo_bs') expensesBsCash += Number(expense.amountBs || 0);
  }
  return {
    dateKey,
    periodLabel: `Día ${dateKey} (Caracas)`,
    businessName: settings.businessName || 'Bodeguita Rosita',
    activeRate,
    txCount: bcv.count + paralelo.count,
    totalSalesUsd: round2(bcv.usd + paralelo.usd),
    totalSalesBs: round2(bcv.bs + paralelo.bs),
    totalCollectedUsd: drawer.totalCollectedUsd,
    totalCollectedBs: drawer.totalCollectedBs,
    collectedUsdCash: byMethod.efectivo_usd.usd,
    collectedBsCash: byMethod.efectivo_bs.bs,
    expensesUsdCash: round2(expensesUsdCash),
    expensesBsCash: round2(expensesBsCash),
    totalDigitalUsd: round2(byMethod.pago_movil.usd + byMethod.zelle.usd + byMethod.punto.usd),
    pagoMovilByAccount: drawer.pagoMovilAccounts,
    zelleUsd: byMethod.zelle.usd,
    puntoBs: byMethod.punto.bs,
  };
}

export function reconcileCash(totals, amounts) {
  const expectedUsdCash = round2(amounts.openingUsdCash + totals.collectedUsdCash - totals.expensesUsdCash);
  const expectedBsCash = round2(amounts.openingBsCash + totals.collectedBsCash - totals.expensesBsCash);
  return {
    expectedUsdCash,
    expectedBsCash,
    diffUsdCash: round2(amounts.countedUsdCash - expectedUsdCash),
    diffBsCash: round2(amounts.countedBsCash - expectedBsCash),
  };
}

export function buildCashClosing(payload, { user, nowIso = new Date().toISOString(), ...data }) {
  const totals = computeClosingTotals({ ...data, nowIso });
  if (payload.dateKey && totals.dateKey !== payload.dateKey) {
    throw new Error('Cambió el día en Caracas. Abre el arqueo de nuevo para revisar los cobros.');
  }
  const amounts = {
    openingUsdCash: parseClosingAmount(payload.openingUsdCash ?? 0),
    openingBsCash: parseClosingAmount(payload.openingBsCash ?? 0),
    countedUsdCash: parseClosingAmount(payload.countedUsdCash),
    countedBsCash: parseClosingAmount(payload.countedBsCash),
  };
  if (!Object.values(amounts).every(Number.isFinite)) {
    throw new Error('Ingresa los montos en ambas monedas. Usa cero si la caja está vacía.');
  }
  return {
    ...totals,
    ...amounts,
    ...reconcileCash(totals, amounts),
    notes: String(payload.notes || '').trim(),
    closedByName: user?.name || '',
    closedByEmail: user?.email || '',
    createdAt: nowIso,
  };
}
