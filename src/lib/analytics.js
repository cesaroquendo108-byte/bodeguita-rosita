import { round2, formatBs, formatUsd } from './rates.js';

const DRAWER_METHODS = [
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'pago_movil', label: 'Pago Movil' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'efectivo_bs', label: 'Efectivo Bs' },
  { id: 'punto', label: 'Punto de Venta' },
  { id: 'mixto', label: 'Pago Mixto' },
];

const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab'];

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normPhone(value) {
  return String(value || '').replace(/[^\d+]/g, '').trim();
}

function parseValidDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnly) {
      const y = Number(dateOnly[1]);
      const m = Number(dateOnly[2]);
      const d = Number(dateOnly[3]);
      const localDate = new Date(y, m - 1, d, 12, 0, 0, 0);
      return Number.isNaN(localDate.getTime()) ? null : localDate;
    }
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeNow(now) {
  const parsed = parseValidDate(now);
  return parsed || new Date();
}

function formatDateKeyLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isSameLocalDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isVoidedSale(sale) {
  if (!sale || typeof sale !== 'object') return true;
  const st = String(sale.status || sale.estado || '').toLowerCase().trim();
  return st === 'anulada' || st === 'cancelled' || st === 'canceled';
}

function getSaleDateRaw(sale) {
  return sale?.createdAt || sale?.date || sale?.fecha || null;
}

function getExpenseDateRaw(expense) {
  return expense?.createdAt || expense?.date || expense?.fecha || null;
}

function getSaleRate(sale, fallbackRate) {
  const r = num(
    sale?.rateApplied ?? sale?.rate ?? sale?.rateUsed ?? sale?.bcvRate ?? sale?.tasa,
    0,
  );
  return r > 0 ? r : Math.max(0, num(fallbackRate, 0));
}

function getExpenseAmounts(expense, fallbackRate) {
  const rate = num(
    expense?.rateApplied ?? expense?.rate ?? expense?.rateUsed ?? expense?.bcvRate ?? expense?.tasa,
    0,
  ) || Math.max(0, num(fallbackRate, 0));
  const currency = String(
    expense?.currencyEntered || expense?.currency || expense?.moneda || 'USD',
  ).toUpperCase();
  let amountUsd = num(expense?.amountUsd ?? expense?.montoUsd, 0);
  let amountBs = num(expense?.amountBs ?? expense?.montoBs, 0);

  if (amountUsd <= 0 && amountBs <= 0) {
    const rawAmount = num(expense?.amount ?? expense?.monto, 0);
    if (currency === 'BS' || currency === 'VES') {
      amountBs = rawAmount;
      if (rate > 0) amountUsd = round2(amountBs / rate);
    } else {
      amountUsd = rawAmount;
      if (rate > 0) amountBs = round2(amountUsd * rate);
    }
  } else if (amountUsd <= 0 && amountBs > 0 && rate > 0) {
    amountUsd = round2(amountBs / rate);
  } else if (amountBs <= 0 && amountUsd > 0 && rate > 0) {
    amountBs = round2(amountUsd * rate);
  }

  return {
    amountUsd: Math.max(0, round2(amountUsd)),
    amountBs: Math.max(0, round2(amountBs)),
  };
}

function getProductUnitCostUsd(prod) {
  if (!prod) return 0;
  const explicitUnit = num(
    prod.costoUnidadUsd ?? prod.costUnitUsd ?? prod.costoUnidad,
    0,
  );
  if (explicitUnit > 0) return explicitUnit;
  const boxCost = num(prod.costoCajaUsd ?? prod.costBoxUsd ?? prod.costoCaja, 0);
  if (boxCost > 0) {
    const unitsBox = Math.max(1, num(prod.unidadesPorCaja ?? prod.unitsPerBox, 1));
    return round2(boxCost / unitsBox);
  }
  return 0;
}

function computeSaleItemsCostUsd(sale, prodById) {
  const items = Array.isArray(sale?.items) ? sale.items : [];
  let total = 0;
  for (const it of items) {
    if (!it) continue;
    const qty = num(it.qty ?? it.quantity, 0);
    if (qty <= 0) continue;
    let unitCost = num(it.unitCostUsd, 0);
    if (unitCost <= 0 && prodById && it.productId) {
      const prod = prodById.get(it.productId);
      if (prod) {
        const baseUnitCost = getProductUnitCostUsd(prod);
        const factor =
          it.mode === 'caja'
            ? Math.max(1, num(it.unidadesPorCaja ?? it.factorUnidades ?? prod.unidadesPorCaja, 1))
            : 1;
        unitCost = round2(baseUnitCost * factor);
      }
    }
    total += unitCost * qty;
  }
  return total;
}

function buildActivePagoMovilBuckets(settings) {
  const rawAccounts = Array.isArray(settings?.pagoMovilAccounts)
    ? settings.pagoMovilAccounts
    : [];
  const accounts = [];
  const byId = new Map();
  const byNormLabel = new Map();

  for (const acc of rawAccounts) {
    if (!acc || typeof acc !== 'object' || acc.active === false) continue;
    const id = String(acc.id || '').trim();
    const label = String(acc.label || '').trim();
    if (!id && !label) continue;
    const entry = {
      id: id || `pm_${accounts.length + 1}`,
      label: label || id || `Cuenta ${accounts.length + 1}`,
      bank: String(acc.bank || acc.banco || '').trim(),
      phone: String(acc.phone || acc.telefono || '').trim(),
      cedula: String(acc.cedula || acc.doc || acc.rif || '').trim(),
      usd: 0,
      bs: 0,
      count: 0,
    };
    accounts.push(entry);
    if (entry.id) byId.set(entry.id, entry);
    const nLabel = normText(entry.label);
    if (nLabel && !byNormLabel.has(nLabel)) byNormLabel.set(nLabel, entry);
  }

  return { accounts, byId, byNormLabel };
}

function resolveAccountTarget(accId, accLabel, buckets, unassigned) {
  const cleanId = String(accId || '').trim();
  if (cleanId && buckets.byId.has(cleanId)) {
    return buckets.byId.get(cleanId);
  }
  const nLabel = normText(accLabel);
  if (nLabel && buckets.byNormLabel.has(nLabel)) {
    return buckets.byNormLabel.get(nLabel);
  }
  return unassigned;
}

function extractAccountIdentifiers(primary, fallback = null) {
  const accId =
    primary?.pagoMovilAccountId ??
    primary?.accountId ??
    primary?.pmAccountId ??
    primary?.pagoMovilAccount?.id ??
    fallback?.pagoMovilAccountId ??
    fallback?.accountId ??
    fallback?.pmAccountId ??
    fallback?.pagoMovilAccount?.id ??
    '';
  const accLabel =
    primary?.pagoMovilAccountLabel ??
    primary?.accountLabel ??
    primary?.pmAccountLabel ??
    primary?.pagoMovilAccount?.label ??
    fallback?.pagoMovilAccountLabel ??
    fallback?.accountLabel ??
    fallback?.pmAccountLabel ??
    fallback?.pagoMovilAccount?.label ??
    '';
  return { accId: String(accId || '').trim(), accLabel: String(accLabel || '').trim() };
}

/**
 * Determina si una fecha ISO pertenece al periodo indicado en hora calendario local.
 */
export function isInPeriod(isoDate, periodId, now = new Date()) {
  if (!periodId || periodId === 'todo') return true;
  const d = parseValidDate(isoDate);
  if (!d) return false;
  const nowRef = normalizeNow(now);

  if (periodId === 'hoy') {
    return isSameLocalDay(d, nowRef);
  }
  if (periodId === '7d') {
    const start7d = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate() - 6,
      0,
      0,
      0,
      0,
    );
    const endToday = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate(),
      23,
      59,
      59,
      999,
    );
    return d >= start7d && d <= endToday;
  }
  if (periodId === 'mes') {
    return d.getFullYear() === nowRef.getFullYear() && d.getMonth() === nowRef.getMonth();
  }
  return true;
}

function isInPreviousPeriod(isoDate, periodId, nowRef) {
  if (!periodId || periodId === 'todo') return false;
  const d = parseValidDate(isoDate);
  if (!d) return false;

  if (periodId === 'hoy') {
    const yesterday = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate() - 1,
      12,
      0,
      0,
      0,
    );
    return isSameLocalDay(d, yesterday);
  }
  if (periodId === '7d') {
    const prevStart = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate() - 13,
      0,
      0,
      0,
      0,
    );
    const currentStart = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate() - 6,
      0,
      0,
      0,
      0,
    );
    return d >= prevStart && d < currentStart;
  }
  if (periodId === 'mes') {
    const prevMonth = new Date(nowRef.getFullYear(), nowRef.getMonth() - 1, 1, 12, 0, 0, 0);
    return d.getFullYear() === prevMonth.getFullYear() && d.getMonth() === prevMonth.getMonth();
  }
  return false;
}

/**
 * Calcula el arqueo real de caja por metodo de pago, cuentas de Pago Movil y tasa BCV vs Paralelo.
 */
export function computeCashDrawerBreakdown(
  sales = [],
  settings = {},
  period = 'hoy',
  activeRate = 0,
  now = new Date(),
  dateFilter,
) {
  const safeSales = Array.isArray(sales) ? sales : [];
  const nowRef = normalizeNow(now);
  const inRange = dateFilter ?? ((date) => isInPeriod(date, period, nowRef));
  const fallbackRate = Math.max(0, num(activeRate, 0));

  const totals = Object.create(null);
  for (const m of DRAWER_METHODS) {
    totals[m.id] = { id: m.id, label: m.label, usd: 0, bs: 0, count: 0 };
  }

  const pmBuckets = buildActivePagoMovilBuckets(settings);
  const unassignedPm = {
    id: 'unassigned',
    label: 'Sin especificar',
    bank: '',
    phone: '',
    cedula: '',
    usd: 0,
    bs: 0,
    count: 0,
  };

  const rateSplitBcv = { count: 0, usd: 0, bs: 0 };
  const rateSplitPar = { count: 0, usd: 0, bs: 0 };

  for (const s of safeSales) {
    const voided = isVoidedSale(s);
    if (voided && !s?.cancelledByReturn) continue;
    const saleRate = getSaleRate(s, fallbackRate);
    const saleDate = getSaleDateRaw(s);

    const saleInRange = inRange(saleDate);

    // Los pagos originales y los reintegros pueden pertenecer a jornadas distintas.
    const returns = Array.isArray(s.returns) ? s.returns : [];
    for (const entry of returns) {
      const usd = round2(num(entry?.refundUsd));
      const bs = round2(num(entry?.refundBs, usd * saleRate));
      if ((usd <= 0 && bs <= 0) || !inRange(entry.createdAt)) continue;
      const row = totals[entry.refundMethod] || totals.efectivo_usd;
      row.usd = round2(row.usd - usd);
      row.bs = round2(row.bs - bs);
      row.count += 1;
      if (row.id === 'pago_movil') {
        const { accId, accLabel } = extractAccountIdentifiers(entry, s);
        const acc = resolveAccountTarget(accId, accLabel, pmBuckets, unassignedPm);
        acc.usd = round2(acc.usd - usd);
        acc.bs = round2(acc.bs - bs);
        acc.count += 1;
      }
    }

    if (saleInRange && !voided) {
      const sUsd = round2(num(s.totalUsd, 0));
      const sBs =
        s.totalBs !== undefined && s.totalBs !== null && num(s.totalBs, 0) > 0
          ? round2(num(s.totalBs, 0))
          : round2(sUsd * saleRate);
      const modeStr = String(s.rateMode || '').toLowerCase();
      const targetRateBucket =
        modeStr.includes('par') || modeStr.includes('usdt') ? rateSplitPar : rateSplitBcv;
      targetRateBucket.count += 1;
      targetRateBucket.usd = round2(targetRateBucket.usd + sUsd);
      targetRateBucket.bs = round2(targetRateBucket.bs + sBs);
    }

    if (s.paymentMethod !== 'fiado') {
      if (!saleInRange) continue;

      const validSplits =
        s.paymentMethod === 'mixto' && Array.isArray(s.paymentSplits)
          ? s.paymentSplits.filter(
              (sp) => num(sp?.amountUsd, 0) > 0 || num(sp?.amountBs, 0) > 0,
            )
          : [];

      if (s.paymentMethod === 'mixto' && validSplits.length > 0) {
        const usedMethods = new Set();
        for (const sp of validSplits) {
          const rawMethod = String(sp?.method || '').trim();
          const mKey = totals[rawMethod] && rawMethod !== 'mixto' ? rawMethod : 'efectivo_usd';
          const spRate = num(sp?.rateApplied ?? sp?.rate, 0) || saleRate;
          const spUsdRaw = num(sp?.amountUsd, 0);
          const spBsRaw = num(sp?.amountBs, 0);
          const spUsd =
            spUsdRaw > 0 ? round2(spUsdRaw) : spRate > 0 ? round2(spBsRaw / spRate) : 0;
          const spBs = spBsRaw > 0 ? round2(spBsRaw) : round2(spUsd * spRate);

          totals[mKey].usd = round2(totals[mKey].usd + spUsd);
          totals[mKey].bs = round2(totals[mKey].bs + spBs);
          usedMethods.add(mKey);

          if (mKey === 'pago_movil' && (spUsd > 0 || spBs > 0)) {
            const { accId, accLabel } = extractAccountIdentifiers(sp, s);
            const acc = resolveAccountTarget(accId, accLabel, pmBuckets, unassignedPm);
            acc.usd = round2(acc.usd + spUsd);
            acc.bs = round2(acc.bs + spBs);
            acc.count += 1;
          }
        }
        // Los importes del pago mixto son brutos. Solo descontar el vuelto una vez.
        if (num(s.changeUsd) > 0) {
          const inBs = s.changeCurrency ? s.changeCurrency === 'BS'
            : usedMethods.has('efectivo_bs') && !usedMethods.has('efectivo_usd');
          const cash = inBs ? totals.efectivo_bs : totals.efectivo_usd;
          cash.usd = round2(cash.usd - num(s.changeUsd));
          cash.bs = round2(cash.bs - num(s.changeBs, s.changeUsd * saleRate));
          usedMethods.add(cash.id);
        }
        for (const mKey of usedMethods) {
          totals[mKey].count += 1;
        }
      } else {
        const mKey = totals[s.paymentMethod] ? s.paymentMethod : 'efectivo_usd';
        // En ventas simples la nota ya refleja las devoluciones. Reconstruir el cobro inicial.
        const rawTotalUsd = round2(num(s.totalUsd) + returns.reduce((sum, r) => sum + num(r?.amountUsd), 0));
        const rawTotalBs = round2(num(s.totalBs, num(s.totalUsd) * saleRate) +
          returns.reduce((sum, r) => sum + num(r?.amountBs, num(r?.amountUsd) * saleRate), 0));
        const rawPaid = returns.length ? rawTotalUsd : s.paidUsd ?? rawTotalUsd;
        let amtUsd = round2(num(rawPaid, 0));
        let amtBs;

        if (amtUsd <= 0 && rawTotalBs > 0 && saleRate > 0) {
          amtUsd = round2(rawTotalBs / saleRate);
        }

        if (rawTotalBs > 0 && Math.abs(amtUsd - rawTotalUsd) < 0.01) {
          amtBs = rawTotalBs;
        } else {
          amtBs = round2(amtUsd * saleRate);
        }

        totals[mKey].usd = round2(totals[mKey].usd + amtUsd);
        totals[mKey].bs = round2(totals[mKey].bs + amtBs);
        totals[mKey].count += 1;

        if (mKey === 'pago_movil' && (amtUsd > 0 || amtBs > 0)) {
          const { accId, accLabel } = extractAccountIdentifiers(s);
          const acc = resolveAccountTarget(accId, accLabel, pmBuckets, unassignedPm);
          acc.usd = round2(acc.usd + amtUsd);
          acc.bs = round2(acc.bs + amtBs);
          acc.count += 1;
        }
      }
    } else {
      const payList = Array.isArray(s.payments) ? s.payments : [];
      for (const pay of payList) {
        if (!pay || !inRange(pay.createdAt || pay.date)) continue;
        const rawMethod = String(pay.method || 'efectivo_usd').trim();
        const mKey = totals[rawMethod] && rawMethod !== 'mixto' ? rawMethod : 'efectivo_usd';
        const payRate = num(pay.rateApplied ?? pay.rate, 0) || saleRate;
        const amtUsdRaw = num(pay.amountUsd, 0);
        const amtBsRaw = num(pay.amountBs, 0);
        const amtUsd =
          amtUsdRaw > 0 ? round2(amtUsdRaw) : payRate > 0 ? round2(amtBsRaw / payRate) : 0;
        const amtBs = amtBsRaw > 0 ? round2(amtBsRaw) : round2(amtUsd * payRate);

        totals[mKey].usd = round2(totals[mKey].usd + amtUsd);
        totals[mKey].bs = round2(totals[mKey].bs + amtBs);
        totals[mKey].count += 1;

        if (mKey === 'pago_movil' && (amtUsd > 0 || amtBs > 0)) {
          const { accId, accLabel } = extractAccountIdentifiers(pay);
          const acc = resolveAccountTarget(accId, accLabel, pmBuckets, unassignedPm);
          acc.usd = round2(acc.usd + amtUsd);
          acc.bs = round2(acc.bs + amtBs);
          acc.count += 1;
        }
      }
    }
  }

  const list = Object.values(totals).filter(
    (row) => row.id !== 'mixto' || row.usd > 0 || row.count > 0,
  );
  const totalCollectedUsd = round2(list.reduce((acc, r) => acc + r.usd, 0));
  const totalCollectedBs = round2(list.reduce((acc, r) => acc + r.bs, 0));

  const pagoMovilAccounts = [...pmBuckets.accounts];
  if (unassignedPm.usd > 0 || unassignedPm.bs > 0 || unassignedPm.count > 0) {
    pagoMovilAccounts.push(unassignedPm);
  }

  const totalRateUsd = round2(rateSplitBcv.usd + rateSplitPar.usd);
  const totalRateBs = round2(rateSplitBcv.bs + rateSplitPar.bs);
  const weightedAvgRate =
    totalRateUsd > 0 ? round2(totalRateBs / totalRateUsd) : round2(fallbackRate);
  const bcvPct = totalRateUsd > 0 ? round2((rateSplitBcv.usd / totalRateUsd) * 100) : 0;
  const paraleloPct = totalRateUsd > 0 ? round2(100 - bcvPct) : 0;

  return {
    list,
    totalCollectedUsd,
    totalCollectedBs,
    pagoMovilAccounts,
    rateSplit: {
      bcv: rateSplitBcv,
      paralelo: rateSplitPar,
      weightedAvgRate,
      bcvPct,
      paraleloPct,
    },
  };
}

/**
 * Calcula KPIs financieros del periodo, comparativa vs periodo anterior y valoracion de inventario.
 */
export function computePeriodFinancialSummary(
  sales = [],
  expenses = [],
  products = [],
  openDebtsByCustomer = [],
  period = 'hoy',
  activeRate = 0,
  now = new Date(),
) {
  const safeSales = Array.isArray(sales) ? sales : [];
  const safeExpenses = Array.isArray(expenses) ? expenses : [];
  const safeProducts = Array.isArray(products) ? products : [];
  const safeDebts = Array.isArray(openDebtsByCustomer) ? openDebtsByCustomer : [];
  const nowRef = normalizeNow(now);
  const fallbackRate = Math.max(0, num(activeRate, 0));

  const prodById = new Map();
  for (const p of safeProducts) {
    if (p?.id) prodById.set(p.id, p);
  }

  const periodSales = safeSales.filter(
    (s) => !isVoidedSale(s) && isInPeriod(getSaleDateRaw(s), period, nowRef),
  );
  const periodExpenses = safeExpenses.filter(
    (e) => e && isInPeriod(getExpenseDateRaw(e), period, nowRef),
  );

  let salesUsd = 0;
  let salesBs = 0;
  let costUsd = 0;
  let totalItemsCount = 0;
  let unitsSoldCount = 0;
  let unitLinesCount = 0;
  let boxLinesCount = 0;
  let unitRevenueUsd = 0;
  let boxRevenueUsd = 0;

  for (const s of periodSales) {
    const sTotal = num(s.totalUsd, 0);
    const sRate = getSaleRate(s, fallbackRate);
    salesUsd += sTotal;
    salesBs +=
      s.totalBs !== undefined && s.totalBs !== null && num(s.totalBs, 0) > 0
        ? num(s.totalBs, 0)
        : sTotal * sRate;
    costUsd += computeSaleItemsCostUsd(s, prodById);

    const items = Array.isArray(s.items) ? s.items : [];
    for (const it of items) {
      if (!it) continue;
      const qty = num(it.qty ?? it.quantity, 0);
      const prod = it.productId ? prodById.get(it.productId) : null;
      const isBox = it.mode === 'caja';
      const unitsBox = Math.max(
        1,
        num(it.unidadesPorCaja ?? it.factorUnidades ?? prod?.unidadesPorCaja, 1),
      );
      const unitsDeducted =
        num(it.unitsDeducted, 0) > 0
          ? num(it.unitsDeducted, 0)
          : isBox
            ? qty * unitsBox
            : qty;
      const lineRev = num(
        it.lineTotalUsd ?? it.subtotalUsd,
        qty * num(it.unitPriceUsd ?? it.priceUsd, 0),
      );

      totalItemsCount += qty;
      unitsSoldCount += unitsDeducted;
      if (isBox) {
        boxLinesCount += 1;
        boxRevenueUsd += lineRev;
      } else {
        unitLinesCount += 1;
        unitRevenueUsd += lineRev;
      }
    }
  }

  salesUsd = round2(salesUsd);
  salesBs = round2(salesBs);
  costUsd = round2(costUsd);
  unitRevenueUsd = round2(unitRevenueUsd);
  boxRevenueUsd = round2(boxRevenueUsd);
  const grossProfitUsd = round2(salesUsd - costUsd);
  const grossMarginPct = salesUsd > 0 ? round2((grossProfitUsd / salesUsd) * 100) : 0;

  let expensesUsd = 0;
  let expensesBs = 0;
  for (const e of periodExpenses) {
    const amt = getExpenseAmounts(e, fallbackRate);
    expensesUsd += amt.amountUsd;
    expensesBs += amt.amountBs;
  }
  expensesUsd = round2(expensesUsd);
  expensesBs = round2(expensesBs);

  const netProfitUsd = round2(grossProfitUsd - expensesUsd);

  let totalPendingDebtUsd = 0;
  for (const grp of safeDebts) {
    if (!grp) continue;
    if (grp.totalDueUsd !== undefined && grp.totalDueUsd !== null) {
      totalPendingDebtUsd += num(grp.totalDueUsd, 0);
    } else if (Array.isArray(grp.sales)) {
      for (const ds of grp.sales) {
        totalPendingDebtUsd += num(ds?.balanceDueUsd ?? ds?.balanceUsd, 0);
      }
    }
  }
  totalPendingDebtUsd = round2(totalPendingDebtUsd);

  let invCostUsd = 0;
  let invRetailUsd = 0;
  for (const p of safeProducts) {
    if (!p || p.activo === false) continue;
    const stock = Math.max(0, num(p.stockUnidades, 0));
    const unitsBox = Math.max(1, num(p.unidadesPorCaja, 1));
    const unitCost = getProductUnitCostUsd(p);
    const explicitUnitPrice = num(p.precioUnidadUsd, 0);
    const unitPrice =
      explicitUnitPrice > 0
        ? explicitUnitPrice
        : num(p.precioCajaUsd, 0) > 0
          ? round2(num(p.precioCajaUsd, 0) / unitsBox)
          : 0;
    invCostUsd += stock * unitCost;
    invRetailUsd += stock * unitPrice;
  }
  invCostUsd = round2(invCostUsd);
  invRetailUsd = round2(invRetailUsd);

  const txCount = periodSales.length;
  const avgTicketUsd = txCount > 0 ? round2(salesUsd / txCount) : 0;
  const avgItemsPerTicket = txCount > 0 ? round2(totalItemsCount / txCount) : 0;

  const prevLabels = {
    hoy: 'vs ayer',
    '7d': 'vs 7d ant.',
    mes: 'vs mes ant.',
  };
  const hasPrevious = period === 'hoy' || period === '7d' || period === 'mes';
  let comparison;

  if (!hasPrevious) {
    comparison = {
      hasPrevious: false,
      previousLabel: '',
      prevSalesUsd: 0,
      prevNetProfitUsd: 0,
      prevTxCount: 0,
      salesDeltaPct: null,
      netDeltaPct: null,
    };
  } else {
    const prevSales = safeSales.filter(
      (s) => !isVoidedSale(s) && isInPreviousPeriod(getSaleDateRaw(s), period, nowRef),
    );
    const prevExpenses = safeExpenses.filter(
      (e) => e && isInPreviousPeriod(getExpenseDateRaw(e), period, nowRef),
    );

    let prevSalesUsd = 0;
    let prevCostUsd = 0;
    for (const ps of prevSales) {
      prevSalesUsd += num(ps.totalUsd, 0);
      prevCostUsd += computeSaleItemsCostUsd(ps, prodById);
    }
    prevSalesUsd = round2(prevSalesUsd);
    prevCostUsd = round2(prevCostUsd);

    let prevExpensesUsd = 0;
    for (const pe of prevExpenses) {
      prevExpensesUsd += getExpenseAmounts(pe, fallbackRate).amountUsd;
    }
    prevExpensesUsd = round2(prevExpensesUsd);

    const prevNetProfitUsd = round2(prevSalesUsd - prevCostUsd - prevExpensesUsd);
    const prevTxCount = prevSales.length;
    const salesDeltaPct =
      prevSalesUsd !== 0
        ? round2(((salesUsd - prevSalesUsd) / Math.abs(prevSalesUsd)) * 100)
        : null;
    const netDeltaPct =
      prevNetProfitUsd !== 0
        ? round2(((netProfitUsd - prevNetProfitUsd) / Math.abs(prevNetProfitUsd)) * 100)
        : null;

    comparison = {
      hasPrevious: true,
      previousLabel: prevLabels[period] || '',
      prevSalesUsd,
      prevNetProfitUsd,
      prevTxCount,
      salesDeltaPct,
      netDeltaPct,
    };
  }

  return {
    periodSales,
    periodExpenses,
    salesUsd,
    salesBs,
    costUsd,
    grossProfitUsd,
    grossMarginPct,
    expensesUsd,
    expensesBs,
    netProfitUsd,
    totalPendingDebtUsd,
    invCostUsd,
    invRetailUsd,
    txCount,
    avgTicketUsd,
    avgItemsPerTicket,
    unitsSoldCount: round2(unitsSoldCount),
    unitLinesCount,
    boxLinesCount,
    unitRevenueUsd,
    boxRevenueUsd,
    comparison,
  };
}

/**
 * Calcula tendencia diaria (7 o 14 dias), distribucion por franjas horarias y hora pico.
 */
export function computeDailyTrendAndHours(
  sales = [],
  period = 'hoy',
  activeRate = 0,
  now = new Date(),
) {
  const safeSales = Array.isArray(sales) ? sales : [];
  const nowRef = normalizeNow(now);
  const numDays = period === 'mes' || period === 'todo' ? 14 : 7;

  const dayMap = new Map();
  const dailySeries = [];

  for (let offset = numDays - 1; offset >= 0; offset -= 1) {
    const d = new Date(
      nowRef.getFullYear(),
      nowRef.getMonth(),
      nowRef.getDate() - offset,
      12,
      0,
      0,
      0,
    );
    const dateKey = formatDateKeyLocal(d);
    const wd = WEEKDAYS_SHORT[d.getDay()] || '';
    const dayNum = d.getDate();
    const monthNum = String(d.getMonth() + 1).padStart(2, '0');
    const isToday = offset === 0;
    const entry = {
      dateKey,
      label: isToday ? 'Hoy' : `${wd} ${String(dayNum).padStart(2, '0')}/${monthNum}`,
      shortLabel: isToday ? 'Hoy' : `${wd} ${dayNum}`,
      salesUsd: 0,
      costUsd: 0,
      profitUsd: 0,
      txCount: 0,
    };
    dayMap.set(dateKey, entry);
    dailySeries.push(entry);
  }

  const dayParts = [
    { id: 'manana', label: 'Manana', rangeLabel: '06-11h', txCount: 0, salesUsd: 0, pct: 0 },
    { id: 'mediodia', label: 'Mediodia', rangeLabel: '12-15h', txCount: 0, salesUsd: 0, pct: 0 },
    { id: 'tarde', label: 'Tarde', rangeLabel: '16-19h', txCount: 0, salesUsd: 0, pct: 0 },
    { id: 'noche', label: 'Noche', rangeLabel: '20-05h', txCount: 0, salesUsd: 0, pct: 0 },
  ];
  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    txCount: 0,
    salesUsd: 0,
  }));

  let periodTotalSalesUsd = 0;
  let periodTotalTx = 0;

  for (const s of safeSales) {
    if (isVoidedSale(s)) continue;
    const rawDate = getSaleDateRaw(s);
    const d = parseValidDate(rawDate);
    if (!d) continue;

    const sUsd = num(s.totalUsd, 0);
    const sCost = computeSaleItemsCostUsd(s, null);
    const key = formatDateKeyLocal(d);

    if (dayMap.has(key)) {
      const dayEntry = dayMap.get(key);
      dayEntry.salesUsd = round2(dayEntry.salesUsd + sUsd);
      dayEntry.costUsd = round2(dayEntry.costUsd + sCost);
      dayEntry.profitUsd = round2(dayEntry.salesUsd - dayEntry.costUsd);
      dayEntry.txCount += 1;
    }

    if (isInPeriod(rawDate, period, nowRef)) {
      const h = d.getHours();
      let partIdx = 3;
      if (h >= 6 && h <= 11) partIdx = 0;
      else if (h >= 12 && h <= 15) partIdx = 1;
      else if (h >= 16 && h <= 19) partIdx = 2;

      dayParts[partIdx].txCount += 1;
      dayParts[partIdx].salesUsd = round2(dayParts[partIdx].salesUsd + sUsd);

      hourBuckets[h].txCount += 1;
      hourBuckets[h].salesUsd = round2(hourBuckets[h].salesUsd + sUsd);

      periodTotalSalesUsd += sUsd;
      periodTotalTx += 1;
    }
  }

  for (const dp of dayParts) {
    if (periodTotalSalesUsd > 0) {
      dp.pct = round2((dp.salesUsd / periodTotalSalesUsd) * 100);
    } else if (periodTotalTx > 0) {
      dp.pct = round2((dp.txCount / periodTotalTx) * 100);
    } else {
      dp.pct = 0;
    }
  }

  const activeHours = hourBuckets.filter((hb) => hb.txCount > 0);
  let peakHour = null;
  if (activeHours.length > 0) {
    activeHours.sort(
      (a, b) => b.txCount - a.txCount || b.salesUsd - a.salesUsd || a.hour - b.hour,
    );
    const best = activeHours[0];
    const hh = String(best.hour).padStart(2, '0');
    peakHour = {
      hour: best.hour,
      label: `${hh}:00 - ${hh}:59`,
      txCount: best.txCount,
      salesUsd: round2(best.salesUsd),
    };
  }

  const maxDailySalesUsd = round2(
    dailySeries.reduce((maxVal, item) => (item.salesUsd > maxVal ? item.salesUsd : maxVal), 0),
  );

  return {
    dailySeries,
    maxDailySalesUsd,
    dayParts,
    peakHour,
  };
}

/**
 * Calcula rankings de productos por ingreso y rentabilidad, y detecta inventario sin rotacion.
 */
export function computeProductAnalytics(periodSales = [], products = [], activeRate = 0) {
  const safeSales = Array.isArray(periodSales) ? periodSales : [];
  const safeProducts = Array.isArray(products) ? products : [];

  const prodById = new Map();
  const prodByName = new Map();
  for (const p of safeProducts) {
    if (!p) continue;
    if (p.id) prodById.set(p.id, p);
    const nName = normText(p.name || p.nombre);
    if (nName && !prodByName.has(nName)) prodByName.set(nName, p);
  }

  const aggMap = new Map();
  const soldIds = new Set();
  const soldNamesWithoutId = new Set();

  for (const s of safeSales) {
    if (isVoidedSale(s)) continue;
    const items = Array.isArray(s.items) ? s.items : [];
    for (const it of items) {
      if (!it) continue;
      const itemProdId = String(it.productId || it.id || '').trim();
      const itemNameRaw = String(it.productName || it.name || '').trim();
      const prod =
        (itemProdId && prodById.get(itemProdId)) ||
        (itemNameRaw && prodByName.get(normText(itemNameRaw))) ||
        null;

      if (itemProdId) {
        soldIds.add(itemProdId);
      } else if (itemNameRaw) {
        soldNamesWithoutId.add(normText(itemNameRaw));
      }

      const key = itemProdId || normText(itemNameRaw) || 'producto';
      const name = String(itemNameRaw || prod?.name || prod?.nombre || 'Producto').trim();
      const category = String(
        it.category || it.categoria || prod?.category || prod?.categoria || 'Otro',
      ).trim();

      const qty = num(it.qty ?? it.quantity, 0);
      const isBox = it.mode === 'caja';
      const unitsBox = Math.max(
        1,
        num(it.unidadesPorCaja ?? it.factorUnidades ?? prod?.unidadesPorCaja, 1),
      );
      const units =
        num(it.unitsDeducted, 0) > 0
          ? num(it.unitsDeducted, 0)
          : isBox
            ? qty * unitsBox
            : qty;

      const lineRev = num(
        it.lineTotalUsd ?? it.subtotalUsd,
        qty * num(it.unitPriceUsd ?? it.priceUsd, 0),
      );
      let unitCost = num(it.unitCostUsd, 0);
      if (unitCost <= 0 && prod) {
        const baseUnitCost = getProductUnitCostUsd(prod);
        unitCost = isBox ? round2(baseUnitCost * unitsBox) : baseUnitCost;
      }
      const lineCost = unitCost * qty;

      const current = aggMap.get(key) || {
        id: itemProdId || key,
        name,
        category,
        units: 0,
        boxUnits: 0,
        singleUnits: 0,
        revenueUsd: 0,
        costUsd: 0,
      };

      current.units += units;
      if (isBox) current.boxUnits += units;
      else current.singleUnits += units;
      current.revenueUsd += lineRev;
      current.costUsd += lineCost;
      aggMap.set(key, current);
    }
  }

  const allItems = Array.from(aggMap.values()).map((item) => {
    const revenueUsd = round2(item.revenueUsd);
    const costUsd = round2(item.costUsd);
    const profitUsd = round2(revenueUsd - costUsd);
    const marginPct = revenueUsd > 0 ? round2((profitUsd / revenueUsd) * 100) : 0;
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      units: round2(item.units),
      boxUnits: round2(item.boxUnits),
      singleUnits: round2(item.singleUnits),
      revenueUsd,
      costUsd,
      profitUsd,
      marginPct,
    };
  });

  const topByRevenue = [...allItems]
    .sort((a, b) => b.revenueUsd - a.revenueUsd || b.units - a.units)
    .slice(0, 8);

  const topByProfit = [...allItems]
    .sort((a, b) => b.profitUsd - a.profitUsd || b.revenueUsd - a.revenueUsd)
    .slice(0, 8);

  const stagnantProducts = [];
  for (const p of safeProducts) {
    if (!p || p.activo === false) continue;
    const stockUnidades = num(p.stockUnidades, 0);
    if (stockUnidades <= 0) continue;

    const pId = String(p.id || '').trim();
    const pName = String(p.name || p.nombre || 'Producto').trim();
    const wasSold =
      (pId && soldIds.has(pId)) || (pName && soldNamesWithoutId.has(normText(pName)));
    if (wasSold) continue;

    const unitsBox = Math.max(1, num(p.unidadesPorCaja, 1));
    const unitCostUsd = round2(getProductUnitCostUsd(p));
    const stockCostUsd = round2(stockUnidades * unitCostUsd);
    const precioUnidadUsd = round2(num(p.precioUnidadUsd, 0));
    const retailUnit =
      precioUnidadUsd > 0
        ? precioUnidadUsd
        : num(p.precioCajaUsd, 0) > 0
          ? round2(num(p.precioCajaUsd, 0) / unitsBox)
          : 0;
    const stockRetailUsd = round2(stockUnidades * retailUnit);

    stagnantProducts.push({
      id: pId,
      name: pName,
      category: String(p.category || p.categoria || 'Otro').trim(),
      stockUnidades,
      unitCostUsd,
      stockCostUsd,
      stockRetailUsd,
      precioUnidadUsd,
    });
  }

  stagnantProducts.sort(
    (a, b) =>
      b.stockCostUsd - a.stockCostUsd ||
      b.stockRetailUsd - a.stockRetailUsd ||
      b.stockUnidades - a.stockUnidades,
  );

  const totalStagnantCostUsd = round2(
    stagnantProducts.reduce((acc, p) => acc + p.stockCostUsd, 0),
  );

  return {
    topByRevenue,
    topByProfit,
    stagnantProducts,
    totalStagnantCostUsd,
  };
}

/**
 * Analiza clientes identificados vs mostrador y antiguedad de cuentas por cobrar (fiados).
 */
export function computeCustomerAndDebtAnalytics(
  periodSales = [],
  openDebtsByCustomer = [],
  activeRate = 0,
  now = new Date(),
) {
  const safeSales = Array.isArray(periodSales) ? periodSales : [];
  const safeDebts = Array.isArray(openDebtsByCustomer) ? openDebtsByCustomer : [];
  const nowRef = normalizeNow(now);
  const nowMs = nowRef.getTime();
  const fallbackRate = Math.max(0, num(activeRate, 0));

  let namedSalesCount = 0;
  let walkInSalesCount = 0;
  const customerMap = new Map();

  for (const s of safeSales) {
    if (isVoidedSale(s)) continue;
    const rawName = String(s.customerName || s.cliente || s.customer || '').trim();
    const nName = normText(rawName);
    const cusId = String(s.customerId || '').trim();
    const cusPhone = String(s.customerPhone || s.telefono || '').trim();

    const isWalkInName =
      !nName ||
      nName === 'cliente de contado' ||
      nName === 'cliente general' ||
      nName === 'mostrador' ||
      nName === 'contado' ||
      nName === 'cliente sin nombre';

    if (isWalkInName && !cusId) {
      walkInSalesCount += 1;
      continue;
    }

    namedSalesCount += 1;
    let key;
    if (cusId) {
      key = `id:${cusId}`;
    } else if (normPhone(cusPhone)) {
      key = `phone:${normPhone(cusPhone)}`;
    } else {
      key = `name:${nName}`;
    }

    const sUsd = num(s.totalUsd, 0);
    const sCreatedAt = String(getSaleDateRaw(s) || '').trim();
    const sDate = parseValidDate(sCreatedAt);
    const sMs = sDate ? sDate.getTime() : 0;

    const current = customerMap.get(key) || {
      key,
      name: rawName || 'Cliente registrado',
      phone: cusPhone,
      visits: 0,
      totalUsd: 0,
      lastPurchaseAt: sCreatedAt,
      _lastMs: sMs,
    };

    current.visits += 1;
    current.totalUsd = round2(current.totalUsd + sUsd);
    if (!current.phone && cusPhone) current.phone = cusPhone;
    if (sMs >= current._lastMs && sCreatedAt) {
      current._lastMs = sMs;
      current.lastPurchaseAt = sCreatedAt;
    }
    customerMap.set(key, current);
  }

  const totalTx = namedSalesCount + walkInSalesCount;
  const namedCustomerSharePct =
    totalTx > 0 ? round2((namedSalesCount / totalTx) * 100) : 0;

  const topCustomers = Array.from(customerMap.values())
    .map((c) => ({
      key: c.key,
      name: c.name,
      phone: c.phone,
      visits: c.visits,
      totalUsd: round2(c.totalUsd),
      avgTicketUsd: c.visits > 0 ? round2(c.totalUsd / c.visits) : 0,
      lastPurchaseAt: c.lastPurchaseAt,
    }))
    .sort((a, b) => b.totalUsd - a.totalUsd || b.visits - a.visits)
    .slice(0, 6);

  const buckets = [
    { id: 'fresh', label: '0 a 3 dias', tone: 'success', count: 0, usd: 0, bs: 0 },
    { id: 'warn', label: '4 a 7 dias', tone: 'warning', count: 0, usd: 0, bs: 0 },
    { id: 'overdue', label: '+7 dias', tone: 'danger', count: 0, usd: 0, bs: 0 },
  ];
  const customerAges = [];

  for (const grp of safeDebts) {
    if (!grp) continue;
    const grpSales = Array.isArray(grp.sales) ? grp.sales : [];
    let maxAgeDays = 0;
    let computedGrpDue = 0;

    for (const s of grpSales) {
      if (!s) continue;
      const dueUsd = round2(
        Math.max(0, num(s.balanceDueUsd ?? s.balanceUsd ?? s.pendingUsd, 0)),
      );
      if (dueUsd <= 0.009) continue;
      computedGrpDue = round2(computedGrpDue + dueUsd);

      const saleDate = parseValidDate(s.createdAt || s.date);
      const ageDays = saleDate
        ? Math.max(0, Math.floor((nowMs - saleDate.getTime()) / 86400000))
        : 0;
      if (ageDays > maxAgeDays) maxAgeDays = ageDays;

      let bucketIdx = 0;
      if (ageDays > 7) bucketIdx = 2;
      else if (ageDays >= 4) bucketIdx = 1;

      const sRate = fallbackRate > 0 ? fallbackRate : Math.max(0, num(s.rateApplied, 0));
      buckets[bucketIdx].count += 1;
      buckets[bucketIdx].usd = round2(buckets[bucketIdx].usd + dueUsd);
      buckets[bucketIdx].bs = round2(buckets[bucketIdx].bs + round2(dueUsd * sRate));
    }

    const totalDueUsd =
      grp.totalDueUsd !== undefined && grp.totalDueUsd !== null
        ? round2(num(grp.totalDueUsd, 0))
        : computedGrpDue;

    if (totalDueUsd > 0 || grpSales.length > 0) {
      customerAges.push({
        customerKey: String(grp.customerKey || '').trim(),
        customerName: String(grp.customerName || 'Cliente').trim(),
        customerPhone: String(grp.customerPhone || '').trim(),
        maxAgeDays,
        totalDueUsd,
      });
    }
  }

  const oldestCustomers = customerAges
    .sort((a, b) => b.maxAgeDays - a.maxAgeDays || b.totalDueUsd - a.totalDueUsd)
    .slice(0, 5);

  return {
    namedSalesCount,
    walkInSalesCount,
    namedCustomerSharePct,
    topCustomers,
    debtAging: {
      buckets,
      oldestCustomers,
    },
  };
}

/**
 * Construye el reporte de cierre diario/periodo en texto limpio para WhatsApp (sin emojis).
 */
export function buildDailyCloseWhatsAppReport({
  businessName = 'Bodeguita Rosita',
  periodLabel = 'Hoy',
  summary = {},
  drawer = {},
  productStats = {},
  lowStockCount = 0,
  zeroPriceCount = 0,
  activeRate = 0,
  now = new Date(),
} = {}) {
  const nowRef = normalizeNow(now);
  const cleanName = String(businessName || 'Bodeguita Rosita').trim();
  const cleanPeriod = String(periodLabel || 'Hoy').trim();
  const dateStr = `${String(nowRef.getDate()).padStart(2, '0')}/${String(
    nowRef.getMonth() + 1,
  ).padStart(2, '0')}/${nowRef.getFullYear()} ${String(nowRef.getHours()).padStart(
    2,
    '0',
  )}:${String(nowRef.getMinutes()).padStart(2, '0')}`;

  const txCount = num(summary?.txCount, Array.isArray(summary?.periodSales) ? summary.periodSales.length : 0);
  const salesUsd = round2(num(summary?.salesUsd, 0));
  const salesBs = round2(num(summary?.salesBs, 0));
  const avgTicketUsd = round2(num(summary?.avgTicketUsd, 0));
  const grossProfitUsd = round2(num(summary?.grossProfitUsd, 0));
  const grossMarginPct = round2(num(summary?.grossMarginPct, 0));
  const expensesUsd = round2(num(summary?.expensesUsd, 0));
  const netProfitUsd = round2(num(summary?.netProfitUsd, 0));
  const totalPendingDebtUsd = round2(num(summary?.totalPendingDebtUsd, 0));

  const lines = [
    `CIERRE DE CAJA - ${cleanName.toUpperCase()}`,
    `Periodo: ${cleanPeriod} | Fecha: ${dateStr}`,
  ];

  if (num(activeRate, 0) > 0) {
    lines.push(`Tasa de referencia: ${formatBs(activeRate)} / USD`);
  }

  lines.push('');
  lines.push('1. RESUMEN COMERCIAL');
  lines.push(`- Ventas (${txCount} ops): ${formatUsd(salesUsd)} (${formatBs(salesBs)})`);
  lines.push(`- Ticket promedio: ${formatUsd(avgTicketUsd)}`);
  lines.push(`- Utilidad bruta: ${formatUsd(grossProfitUsd)} (Margen ${grossMarginPct}%)`);
  lines.push(`- Gastos operativos: ${formatUsd(expensesUsd)}`);
  lines.push(`- Utilidad neta: ${formatUsd(netProfitUsd)}`);

  lines.push('');
  lines.push(`2. ARQUEO DE CAJA (COBRADO: ${formatUsd(num(drawer?.totalCollectedUsd, 0))})`);

  const drawerList = Array.isArray(drawer?.list) ? drawer.list : [];
  const activeMethods = drawerList.filter((m) => num(m?.usd, 0) > 0 || num(m?.count, 0) > 0);
  if (activeMethods.length === 0) {
    lines.push('- Sin cobros registrados en el periodo.');
  } else {
    for (const m of activeMethods) {
      lines.push(
        `- ${m.label}: ${formatUsd(m.usd)} (${formatBs(m.bs)}) - ${num(m.count, 0)} ops`,
      );
    }
  }

  const pmAccounts = Array.isArray(drawer?.pagoMovilAccounts) ? drawer.pagoMovilAccounts : [];
  if (pmAccounts.length > 0) {
    lines.push('Detalle Pago Movil por cuenta:');
    for (const acc of pmAccounts) {
      const bankSuffix = acc.bank ? ` (${acc.bank})` : '';
      lines.push(
        `- ${acc.label}${bankSuffix}: ${formatUsd(acc.usd)} (${formatBs(acc.bs)}) - ${num(
          acc.count,
          0,
        )} ops`,
      );
    }
  }

  const bcv = drawer?.rateSplit?.bcv;
  const par = drawer?.rateSplit?.paralelo;
  if (bcv && par && (num(bcv.count, 0) > 0 || num(par.count, 0) > 0)) {
    lines.push('');
    lines.push('3. COMPARATIVA DE TASAS (BCV VS PARALELO)');
    lines.push(
      `- BCV: ${num(bcv.count, 0)} ops | ${formatUsd(bcv.usd)} (${round2(
        num(drawer.rateSplit.bcvPct, 0),
      )}%)`,
    );
    lines.push(
      `- Paralelo: ${num(par.count, 0)} ops | ${formatUsd(par.usd)} (${round2(
        num(drawer.rateSplit.paraleloPct, 0),
      )}%)`,
    );
    lines.push(
      `- Tasa promedio ponderada: ${formatBs(num(drawer.rateSplit.weightedAvgRate, activeRate))} / USD`,
    );
  }

  const topProduct = Array.isArray(productStats?.topByRevenue)
    ? productStats.topByRevenue[0]
    : null;
  lines.push('');
  lines.push('4. PRODUCTO LIDER, FIADOS E INVENTARIO');
  if (topProduct) {
    lines.push(
      `- Top producto: ${topProduct.name} (${formatUsd(topProduct.revenueUsd)} | ${topProduct.units} uds)`,
    );
  } else {
    lines.push('- Top producto: Sin ventas en el periodo.');
  }
  lines.push(`- Fiados por cobrar (acumulado): ${formatUsd(totalPendingDebtUsd)}`);
  lines.push(
    `- Alertas inventario: ${Math.max(0, num(lowStockCount, 0))} stock bajo | ${Math.max(
      0,
      num(zeroPriceCount, 0),
    )} sin precio`,
  );

  return lines.join('\n');
}
