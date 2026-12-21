import { round2, usdToBs, currentCaracasDate } from './rates.js';
import { computeCashDrawerBreakdown } from './analytics.js';

export function sanitizeExcelCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? val : '';
  if (typeof val === 'boolean') return val;

  const str = String(val);
  if (!str) return '';

  const trimmed = str.trim();
  const startsDangerous = /^[=+\-@\t\r]/.test(str) || /^[=+\-@\t\r]/.test(trimmed);
  const isPureNumber =
    trimmed.length > 0 &&
    /^[+-]?\d+(\.\d+)?$/.test(trimmed) &&
    Number.isFinite(Number(trimmed));

  if (startsDangerous && !isPureNumber) {
    return `'${str}`;
  }
  return str;
}

function sanitizeSheetName(name) {
  return String(name || 'Hoja').replace(/[\\/*?:\[\]]/g, '').trim().slice(0, 31) || 'Hoja';
}

function todayStamp() {
  return currentCaracasDate();
}

function formatDateCell(val) {
  if (!val) return '';
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 19).replace('T', ' ');
  return s;
}

function resolveRate(settings) {
  const rate = Number(
    settings?.activeRate ??
      settings?.rateBcv ??
      settings?.bcvRate ??
      settings?.rate ??
      settings?.tasaBcv ??
      settings?.exchangeRate ??
      0,
  );
  return Number.isFinite(rate) && rate > 0 ? rate : 0;
}

function resolveBusinessName(settings) {
  return String(
    settings?.businessName || settings?.storeName || settings?.nombreNegocio || 'Bodeguita Rosita',
  ).trim();
}

function appendSheet(XLSX, wb, sheetName, rows, columns) {
  const cleanName = sanitizeSheetName(sheetName);
  const ws = rows.length
    ? XLSX.utils.json_to_sheet(rows, { header: columns })
    : XLSX.utils.aoa_to_sheet([columns]);

  const colWidths = columns.map((col) => {
    let maxLen = String(col).length;
    for (const row of rows) {
      const len = String(row?.[col] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 10), 48) };
  });
  ws['!cols'] = colWidths;
  XLSX.utils.book_append_sheet(wb, ws, cleanName);
}

function stockStatus(stock, minStock) {
  if (stock <= 0) return 'Agotado';
  if (stock <= minStock) return 'Bajo';
  return 'OK';
}

/**
 * Exporta el catalogo de productos y su valoracion en USD/Bs a un libro Excel (.xlsx).
 */
export async function exportCatalogExcel(products = [], settings = {}) {
  const xlsxMod = await import('xlsx');
  const XLSX = xlsxMod?.utils ? xlsxMod : xlsxMod?.default || xlsxMod;
  const list = Array.isArray(products) ? [...products] : [];
  list.sort((a, b) => (a?.indexFoto ?? 9999) - (b?.indexFoto ?? 9999) || String(a?.name || '').localeCompare(String(b?.name || '')));

  const rate = resolveRate(settings);
  const wb = XLSX.utils.book_new();

  const inventoryCols = [
    'ID',
    'Foto #',
    'SKU',
    'Producto',
    'Marca',
    'Categoría',
    'Empaque',
    'Unid/Caja',
    'Tiros/Unid',
    'Calibre',
    'Stock (Unid)',
    'Cajas Equiv.',
    'Stock Mínimo',
    'Estado Stock',
    'Costo Caja ($)',
    'Costo Caja (Bs.)',
    'Costo Unit. ($)',
    'Costo Unit. (Bs.)',
    'Precio Unit. ($)',
    'Precio Unit. (Bs.)',
    'Precio Caja ($)',
    'Precio Caja (Bs.)',
    'Valor Costo ($)',
    'Valor Costo (Bs.)',
    'Valor Venta ($)',
    'Valor Venta (Bs.)',
    'Ref. Factura USD',
    'Confianza',
    'Activo',
    'Notas Empaque',
  ];

  const categoryTotals = new Map();
  const lowStockRows = [];

  const inventoryRows = list.map((p) => {
    const unidadesPorCaja = Math.max(1, Number(p?.unidadesPorCaja) || 1);
    const stockUnidades = Number(p?.stockUnidades) || 0;
    const stockMinimo = Number(p?.stockMinimo) || 0;
    const costoCajaUsd = round2(p?.costoCajaUsd);
    const explicitUnitCost = Number(p?.costoUnidadUsd || 0);
    const costoUnitUsd = explicitUnitCost > 0 ? round2(explicitUnitCost) : round2(costoCajaUsd / unidadesPorCaja);
    const precioUnidadUsd = round2(p?.precioUnidadUsd);
    const precioCajaUsd = round2(p?.precioCajaUsd);
    const precioRefUnit = precioUnidadUsd > 0 ? precioUnidadUsd : round2(precioCajaUsd / unidadesPorCaja);
    const valorCostoUsd = round2(stockUnidades * costoUnitUsd);
    const valorVentaUsd = round2(stockUnidades * precioRefUnit);
    const estado = stockStatus(stockUnidades, stockMinimo);
    const cat = p?.category || 'Otro';

    const catEntry = categoryTotals.get(cat) || {
      category: cat,
      products: 0,
      units: 0,
      lowCount: 0,
      costUsd: 0,
      saleUsd: 0,
    };
    catEntry.products += 1;
    catEntry.units += stockUnidades;
    if (stockUnidades <= stockMinimo) catEntry.lowCount += 1;
    catEntry.costUsd = round2(catEntry.costUsd + valorCostoUsd);
    catEntry.saleUsd = round2(catEntry.saleUsd + valorVentaUsd);
    categoryTotals.set(cat, catEntry);

    const row = {
      ID: sanitizeExcelCell(p?.id || ''),
      'Foto #': p?.indexFoto ?? '',
      SKU: sanitizeExcelCell(p?.sku || ''),
      Producto: sanitizeExcelCell(p?.name || ''),
      Marca: sanitizeExcelCell(p?.brand || ''),
      Categoría: sanitizeExcelCell(cat),
      Empaque: sanitizeExcelCell(p?.cantidadCajaTexto || ''),
      'Unid/Caja': unidadesPorCaja,
      'Tiros/Unid': p?.tirosPorUnidad ?? '',
      Calibre: sanitizeExcelCell(p?.calibre || ''),
      'Stock (Unid)': stockUnidades,
      'Cajas Equiv.': round2(stockUnidades / unidadesPorCaja),
      'Stock Mínimo': stockMinimo,
      'Estado Stock': estado,
      'Costo Caja ($)': costoCajaUsd,
      'Costo Caja (Bs.)': rate > 0 ? usdToBs(costoCajaUsd, rate) : '',
      'Costo Unit. ($)': costoUnitUsd,
      'Costo Unit. (Bs.)': rate > 0 ? usdToBs(costoUnitUsd, rate) : '',
      'Precio Unit. ($)': precioUnidadUsd,
      'Precio Unit. (Bs.)': rate > 0 ? usdToBs(precioUnidadUsd, rate) : '',
      'Precio Caja ($)': precioCajaUsd,
      'Precio Caja (Bs.)': rate > 0 ? usdToBs(precioCajaUsd, rate) : '',
      'Valor Costo ($)': valorCostoUsd,
      'Valor Costo (Bs.)': rate > 0 ? usdToBs(valorCostoUsd, rate) : '',
      'Valor Venta ($)': valorVentaUsd,
      'Valor Venta (Bs.)': rate > 0 ? usdToBs(valorVentaUsd, rate) : '',
      'Ref. Factura USD': sanitizeExcelCell(p?.costoFacturaRef || ''),
      Confianza: sanitizeExcelCell(p?.confianza || ''),
      Activo: p?.activo === false ? 'No' : 'Sí',
      'Notas Empaque': sanitizeExcelCell(p?.notasEmpaque || ''),
    };

    if (stockUnidades <= stockMinimo) {
      lowStockRows.push(row);
    }
    return row;
  });

  const summaryCols = [
    'Categoría',
    'Productos',
    'Unidades Totales',
    'Alertas Stock',
    'Valor Costo ($)',
    'Valor Venta ($)',
    'Valor Venta (Bs.)',
  ];
  const summaryRows = Array.from(categoryTotals.values()).map((c) => ({
    Categoría: sanitizeExcelCell(c.category),
    Productos: c.products,
    'Unidades Totales': c.units,
    'Alertas Stock': c.lowCount,
    'Valor Costo ($)': c.costUsd,
    'Valor Venta ($)': c.saleUsd,
    'Valor Venta (Bs.)': rate > 0 ? usdToBs(c.saleUsd, rate) : '',
  }));

  appendSheet(XLSX, wb, 'Inventario', inventoryRows, inventoryCols);
  appendSheet(XLSX, wb, 'Por Categoría', summaryRows, summaryCols);
  appendSheet(XLSX, wb, 'Alertas Stock', lowStockRows, inventoryCols);

  const slug = resolveBusinessName(settings).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pirocontrol';
  XLSX.writeFile(wb, `${slug}-inventario-${todayStamp()}.xlsx`);
}

function buildAccountLabelMap(settings) {
  const map = new Map();
  const list = Array.isArray(settings?.pagoMovilAccounts) ? settings.pagoMovilAccounts : [];
  for (const acc of list) {
    if (!acc || typeof acc !== 'object') continue;
    const id = String(acc.id || '').trim();
    const label = String(acc.label || '').trim();
    if (id && label) map.set(id, label);
  }
  return map;
}

function resolvePagoMovilAccountCell(sale, settings) {
  const labelMap = buildAccountLabelMap(settings);
  const pickLabel = (obj, fallbackObj = null) => {
    const directLabel = String(
      obj?.pagoMovilAccountLabel ??
        obj?.accountLabel ??
        obj?.pmAccountLabel ??
        obj?.pagoMovilAccount?.label ??
        fallbackObj?.pagoMovilAccountLabel ??
        fallbackObj?.accountLabel ??
        fallbackObj?.pmAccountLabel ??
        fallbackObj?.pagoMovilAccount?.label ??
        '',
    ).trim();
    if (directLabel) return directLabel;

    const id = String(
      obj?.pagoMovilAccountId ??
        obj?.accountId ??
        obj?.pmAccountId ??
        obj?.pagoMovilAccount?.id ??
        fallbackObj?.pagoMovilAccountId ??
        fallbackObj?.accountId ??
        fallbackObj?.pmAccountId ??
        fallbackObj?.pagoMovilAccount?.id ??
        '',
    ).trim();
    if (id && labelMap.has(id)) return labelMap.get(id);
    return '';
  };

  const method = String(sale?.paymentMethod || sale?.metodoPago || sale?.method || '').trim();
  if (method === 'mixto' && Array.isArray(sale?.paymentSplits)) {
    const pmSplits = sale.paymentSplits.filter(
      (sp) =>
        sp &&
        String(sp.method || '').trim() === 'pago_movil' &&
        (Number(sp.amountUsd || 0) > 0 || Number(sp.amountBs || 0) > 0),
    );
    if (pmSplits.length > 0) {
      const labels = [];
      for (const sp of pmSplits) {
        const lbl = pickLabel(sp, sale) || 'Sin especificar';
        if (!labels.includes(lbl)) labels.push(lbl);
      }
      return labels.join(' | ');
    }
  }

  if (method === 'pago_movil') {
    return pickLabel(sale) || 'Sin especificar';
  }

  if (method === 'fiado' && Array.isArray(sale?.payments)) {
    const pmPayments = sale.payments.filter(
      (p) =>
        p &&
        String(p.method || '').trim() === 'pago_movil' &&
        (Number(p.amountUsd || 0) > 0 || Number(p.amountBs || 0) > 0),
    );
    if (pmPayments.length > 0) {
      const labels = [];
      for (const p of pmPayments) {
        const lbl = pickLabel(p) || 'Sin especificar';
        if (!labels.includes(lbl)) labels.push(lbl);
      }
      return labels.join(' | ');
    }
  }

  return String(sale?.pagoMovilAccountLabel || '').trim();
}

function normalizeSale(sale, fallbackRate, settings = {}) {
  const rate = Number(sale?.rateApplied ?? sale?.bcvRate ?? sale?.rateUsed ?? sale?.rate ?? sale?.tasa ?? fallbackRate) || 0;
  const isVoided = sale?.status === 'anulada' || sale?.status === 'cancelled';
  const totalUsd = round2(sale?.totalUsd ?? sale?.total ?? 0);
  const totalBs = round2(sale?.totalBs ?? (rate > 0 ? usdToBs(totalUsd, rate) : 0));
  const rawPaid = sale?.paidUsd ?? sale?.abonadoUsd;
  const isCredit = Boolean(
    sale?.isCredit ||
    sale?.fiado ||
    sale?.paymentMethod === 'fiado' ||
    String(sale?.status || sale?.estado || '').toLowerCase().includes('fiado') ||
    String(sale?.status || sale?.estado || '').toLowerCase().includes('pendiente'),
  );
  const paidUsd = isVoided
    ? 0
    : rawPaid !== undefined && rawPaid !== null
      ? round2(rawPaid)
      : isCredit
        ? 0
        : totalUsd;
  const rawPending = sale?.balanceDueUsd ?? sale?.balanceUsd ?? sale?.pendingUsd;
  const pendingUsd = isVoided
    ? 0
    : rawPending !== undefined && rawPending !== null
      ? round2(rawPending)
      : round2(Math.max(0, totalUsd - paidUsd));

  return {
    id: sale?.folio || sale?.id || '',
    date: formatDateCell(sale?.createdAt || sale?.date || sale?.fecha),
    customer: sale?.customerName || sale?.cliente || sale?.customer || 'Mostrador',
    phone: sale?.customerPhone || sale?.telefono || '',
    status: isVoided ? 'Anulada' : pendingUsd > 0 ? 'Fiado / Pendiente' : (sale?.status || sale?.estado || 'Pagada'),
    method: sale?.paymentMethod || sale?.metodoPago || sale?.method || '',
    pagoMovilAccount: resolvePagoMovilAccountCell(sale, settings),
    currency: sale?.rateMode === 'paralelo' ? 'USD (Paralelo)' : (sale?.currency || sale?.moneda || 'USD'),
    rate,
    totalUsd,
    totalBs,
    paidUsd,
    pendingUsd,
    isVoided,
    items: Array.isArray(sale?.items) ? sale.items : [],
    notes: sale?.notes || sale?.notas || '',
  };
}

function normalizeExpense(expense, fallbackRate) {
  const rate = Number(expense?.rateApplied ?? expense?.bcvRate ?? expense?.rateUsed ?? expense?.rate ?? expense?.tasa ?? fallbackRate) || 0;
  const currency = String(expense?.currencyEntered || expense?.currency || expense?.moneda || 'USD').toUpperCase();
  let amountUsd = round2(expense?.amountUsd ?? expense?.montoUsd ?? 0);
  let amountBs = round2(expense?.amountBs ?? expense?.montoBs ?? 0);

  if (amountUsd === 0 && amountBs === 0) {
    const rawAmount = Number(expense?.amount ?? expense?.monto ?? 0) || 0;
    if (currency === 'BS' || currency === 'VES') {
      amountBs = round2(rawAmount);
      if (rate > 0) amountUsd = round2(amountBs / rate);
    } else {
      amountUsd = round2(rawAmount);
      if (rate > 0) amountBs = usdToBs(amountUsd, rate);
    }
  } else if (amountUsd === 0 && amountBs > 0 && rate > 0) {
    amountUsd = round2(amountBs / rate);
  } else if (amountBs === 0 && amountUsd > 0 && rate > 0) {
    amountBs = usdToBs(amountUsd, rate);
  }

  return {
    id: expense?.id || '',
    date: formatDateCell(expense?.createdAt || expense?.date || expense?.fecha),
    category: expense?.category || expense?.categoria || 'General',
    concept: expense?.concept || expense?.description || expense?.concepto || expense?.title || '',
    method: expense?.method || expense?.paymentMethod || expense?.metodoPago || '',
    currency,
    amountUsd,
    amountBs,
    notes: expense?.notes || expense?.notas || '',
  };
}

/**
 * Construye las hojas y filas del reporte de ventas/gastos para exportacion a Excel.
 */
export function buildSalesExportData(sales = [], expenses = [], settings = {}) {
  const rate = resolveRate(settings);
  const rawSales = Array.isArray(sales) ? sales : [];
  const normSales = rawSales.map((s) => normalizeSale(s, rate, settings));
  const activeSales = normSales.filter((s) => !s.isVoided);
  const normExpenses = (Array.isArray(expenses) ? expenses : []).map((e) => normalizeExpense(e, rate));

  const totalSoldUsd = round2(activeSales.reduce((acc, s) => acc + s.totalUsd, 0));
  const totalSoldBs = round2(activeSales.reduce((acc, s) => acc + s.totalBs, 0));
  const totalPaidUsd = round2(activeSales.reduce((acc, s) => acc + s.paidUsd, 0));
  const totalPendingUsd = round2(activeSales.reduce((acc, s) => acc + s.pendingUsd, 0));
  const totalExpensesUsd = round2(normExpenses.reduce((acc, e) => acc + e.amountUsd, 0));
  const totalExpensesBs = round2(normExpenses.reduce((acc, e) => acc + e.amountBs, 0));
  const netUsd = round2(totalPaidUsd - totalExpensesUsd);
  const avgTicketUsd = activeSales.length > 0 ? round2(totalSoldUsd / activeSales.length) : 0;
  const avgTicketBs =
    rate > 0
      ? usdToBs(avgTicketUsd, rate)
      : activeSales.length > 0
        ? round2(totalSoldBs / activeSales.length)
        : 0;

  const drawer = computeCashDrawerBreakdown(rawSales, settings, 'todo', rate);
  const pmMethodTotal = drawer.list.find((m) => m.id === 'pago_movil') || {
    usd: 0,
    bs: 0,
    count: 0,
  };

  const summaryCols = ['Indicador', 'Valor'];
  const summaryRows = [
    { Indicador: 'Negocio', Valor: sanitizeExcelCell(resolveBusinessName(settings)) },
    { Indicador: 'Fecha de exportación', Valor: todayStamp() },
    { Indicador: 'Tasa BCV de referencia (Bs./$)', Valor: rate || 'No definida' },
    { Indicador: 'Total operaciones de venta', Valor: activeSales.length },
    { Indicador: 'Ticket promedio ($)', Valor: avgTicketUsd },
    { Indicador: 'Ticket promedio (Bs.)', Valor: avgTicketBs },
    { Indicador: 'Total vendido ($)', Valor: totalSoldUsd },
    { Indicador: 'Total vendido (Bs.)', Valor: totalSoldBs },
    { Indicador: 'Total cobrado ($)', Valor: totalPaidUsd },
    { Indicador: 'Total por cobrar / Fiados ($)', Valor: totalPendingUsd },
    { Indicador: 'Total cobrado Pago Movil ($)', Valor: pmMethodTotal.usd },
    { Indicador: 'Total cobrado Pago Movil (Bs.)', Valor: pmMethodTotal.bs },
    ...drawer.pagoMovilAccounts.flatMap((acc) => [
      { Indicador: sanitizeExcelCell(`Pago Movil - ${acc.label} ($)`), Valor: acc.usd },
      { Indicador: sanitizeExcelCell(`Pago Movil - ${acc.label} (Bs.)`), Valor: acc.bs },
      { Indicador: sanitizeExcelCell(`Pago Movil - ${acc.label} (Ops)`), Valor: acc.count },
    ]),
    { Indicador: 'Total gastos registrados', Valor: normExpenses.length },
    { Indicador: 'Total gastos ($)', Valor: totalExpensesUsd },
    { Indicador: 'Total gastos (Bs.)', Valor: totalExpensesBs },
    { Indicador: 'Flujo neto cobrado - gastos ($)', Valor: netUsd },
    { Indicador: 'Flujo neto estimado (Bs.)', Valor: rate > 0 ? usdToBs(netUsd, rate) : '' },
  ];

  const salesCols = [
    'ID',
    'Fecha',
    'Cliente',
    'Teléfono',
    'Estado',
    'Método Pago',
    'Cuenta Pago Movil',
    'Moneda',
    'Cant. Ítems',
    'Tasa BCV',
    'Total ($)',
    'Total (Bs.)',
    'Abonado ($)',
    'Pendiente ($)',
    'Notas',
  ];
  const salesRows = normSales.map((s) => ({
    ID: sanitizeExcelCell(s.id),
    Fecha: s.date,
    Cliente: sanitizeExcelCell(s.customer),
    Teléfono: sanitizeExcelCell(s.phone),
    Estado: sanitizeExcelCell(s.status),
    'Método Pago': sanitizeExcelCell(s.method),
    'Cuenta Pago Movil': sanitizeExcelCell(s.pagoMovilAccount),
    Moneda: sanitizeExcelCell(s.currency),
    'Cant. Ítems': s.items.reduce((acc, it) => acc + (Number(it?.qty ?? it?.quantity ?? 1) || 1), 0),
    'Tasa BCV': s.rate || '',
    'Total ($)': s.totalUsd,
    'Total (Bs.)': s.totalBs,
    'Abonado ($)': s.paidUsd,
    'Pendiente ($)': s.pendingUsd,
    Notas: sanitizeExcelCell(s.notes),
  }));

  const detailCols = [
    'ID Venta',
    'Fecha',
    'Cliente',
    'Producto',
    'Modo Venta',
    'Cantidad',
    'Precio Unit. ($)',
    'Subtotal ($)',
    'Subtotal (Bs.)',
  ];
  const detailRows = [];
  for (const s of activeSales) {
    for (const item of s.items) {
      const qty = Number(item?.qty ?? item?.quantity ?? 1) || 1;
      const unitPrice = round2(item?.unitPriceUsd ?? item?.priceUsd ?? 0);
      const subtotalUsd = round2(item?.subtotalUsd ?? qty * unitPrice);
      detailRows.push({
        'ID Venta': sanitizeExcelCell(s.id),
        Fecha: s.date,
        Cliente: sanitizeExcelCell(s.customer),
        Producto: sanitizeExcelCell(item?.name || item?.productName || ''),
        'Modo Venta': sanitizeExcelCell(item?.mode || item?.unitType || 'Unidad'),
        Cantidad: qty,
        'Precio Unit. ($)': unitPrice,
        'Subtotal ($)': subtotalUsd,
        'Subtotal (Bs.)': s.rate > 0 ? usdToBs(subtotalUsd, s.rate) : '',
      });
    }
  }

  const debtRows = salesRows.filter((r) => Number(r['Pendiente ($)']) > 0);

  const expenseCols = [
    'ID',
    'Fecha',
    'Categoría',
    'Concepto',
    'Método Pago',
    'Moneda',
    'Monto ($)',
    'Monto (Bs.)',
    'Notas',
  ];
  const expenseRows = normExpenses.map((e) => ({
    ID: sanitizeExcelCell(e.id),
    Fecha: e.date,
    Categoría: sanitizeExcelCell(e.category),
    Concepto: sanitizeExcelCell(e.concept),
    'Método Pago': sanitizeExcelCell(e.method),
    Moneda: sanitizeExcelCell(e.currency),
    'Monto ($)': e.amountUsd,
    'Monto (Bs.)': e.amountBs,
    Notas: sanitizeExcelCell(e.notes),
  }));

  return {
    summaryCols,
    summaryRows,
    salesCols,
    salesRows,
    detailCols,
    detailRows,
    debtRows,
    expenseCols,
    expenseRows,
  };
}

/**
 * Exporta ventas, detalle de items, fiados pendientes y gastos a Excel (.xlsx).
 */
export async function exportSalesExcel(sales = [], expenses = [], settings = {}) {
  const xlsxMod = await import('xlsx');
  const XLSX = xlsxMod?.utils ? xlsxMod : xlsxMod?.default || xlsxMod;
  const {
    summaryCols,
    summaryRows,
    salesCols,
    salesRows,
    detailCols,
    detailRows,
    debtRows,
    expenseCols,
    expenseRows,
  } = buildSalesExportData(sales, expenses, settings);

  const wb = XLSX.utils.book_new();

  appendSheet(XLSX, wb, 'Resumen', summaryRows, summaryCols);
  appendSheet(XLSX, wb, 'Ventas', salesRows, salesCols);
  appendSheet(XLSX, wb, 'Detalle Ítems', detailRows, detailCols);
  appendSheet(XLSX, wb, 'Fiados Pendientes', debtRows, salesCols);
  appendSheet(XLSX, wb, 'Gastos', expenseRows, expenseCols);

  const slug = resolveBusinessName(settings).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pirocontrol';
  XLSX.writeFile(wb, `${slug}-ventas-gastos-${todayStamp()}.xlsx`);
}
