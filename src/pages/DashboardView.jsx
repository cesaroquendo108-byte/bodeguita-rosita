import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Check,
  Clock,
  Copy,
  DollarSign,
  Download,
  Image as ImageIcon,
  Layers,
  Lock,
  Package,
  PauseCircle,
  Percent,
  Share2,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { CashClosingHistory, CashClosingModal } from '../components/CashClosing.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { currentCaracasDate, formatBs, formatUsd, round2 } from '../lib/rates.js';
import { computeComboEffectiveStock } from '../lib/combos.js';
import { exportSalesExcel } from '../lib/exportExcel.js';
import { renderDailyClosePngBlob, shareOrDownloadPng } from '../lib/receiptCanvas.js';
import { can, ACTIONS } from '../lib/permissions.js';
import {
  buildDailyCloseWhatsAppReport,
  computeCashDrawerBreakdown,
  computeCustomerAndDebtAnalytics,
  computeDailyTrendAndHours,
  computePeriodFinancialSummary,
  computeProductAnalytics,
} from '../lib/analytics.js';

const PERIODS = [
  { id: 'hoy', label: 'Hoy' },
  { id: '7d', label: '7 dias' },
  { id: 'mes', label: 'Mes' },
  { id: 'todo', label: 'Todo' },
];

function formatDeltaText(deltaPct, previousLabel) {
  const num = Number(deltaPct);
  if (!Number.isFinite(num)) return '';
  const sign = num > 0 ? '+' : '';
  const pctText = `${sign}${num.toFixed(1)}%`;
  const lbl = String(previousLabel || '').trim();
  if (!lbl) return pctText;
  return /^vs\b/i.test(lbl) ? `${pctText} ${lbl}` : `${pctText} vs ${lbl}`;
}

function formatCompactUsd(amount) {
  const n = Number(amount || 0);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  if (n >= 100) return `$${Math.round(n)}`;
  return `$${round2(n)}`;
}

function resolveAgingToneClass(tone, id, index) {
  const t = String(tone || '').toLowerCase();
  if (t === 'danger' || t === 'red' || t === 'critical' || t === 'high') return 'danger';
  if (t === 'warning' || t === 'amber' || t === 'yellow' || t === 'medium') return 'warning';
  if (t === 'success' || t === 'ok' || t === 'green' || t === 'low') return 'success';
  const key = String(id || '').toLowerCase();
  if (key.includes('7_plus') || key.includes('over') || index === 2) return 'danger';
  if (key.includes('4_7') || index === 1) return 'warning';
  return 'success';
}

function renderDeltaBadge(deltaPct, previousLabel) {
  if (deltaPct === null || deltaPct === undefined) return null;
  const num = Number(deltaPct);
  if (!Number.isFinite(num)) return null;
  const isPositive = num >= 0;
  return (
    <span className={`kpi-delta-badge ${isPositive ? 'positive' : 'negative'}`}>
      {isPositive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      <span>{formatDeltaText(num, previousLabel)}</span>
    </span>
  );
}

export default function DashboardView({ onGoTab }) {
  const {
    sales = [],
    expenses = [],
    products = [],
    settings = {},
    activeRate = 0,
    openDebtsByCustomer = [],
    role,
    isDemo = false,
  } = useStore();

  const canClose = can(role, ACTIONS.CASH_CLOSE, { isDemo });
  const [closingOpen, setClosingOpen] = useState(false);
  const canExportExcel = can(role, ACTIONS.EXPORT_EXCEL, { isDemo });

  const [period, setPeriod] = useState('hoy');
  const [exporting, setExporting] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [exportError, setExportError] = useState('');
  const [copied, setCopied] = useState(false);
  const [topMetric, setTopMetric] = useState('revenue');
  const [selectedDayKey, setSelectedDayKey] = useState(null);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const now = useMemo(
    () => new Date(),
    [sales, expenses, products, settings, openDebtsByCustomer, period, activeRate],
  );

  const activeProducts = useMemo(
    () => (Array.isArray(products) ? products.filter((p) => p?.activo !== false) : []),
    [products],
  );

  const summary = useMemo(
    () =>
      computePeriodFinancialSummary(
        sales,
        expenses,
        products,
        openDebtsByCustomer,
        period,
        activeRate,
        now,
      ) || {},
    [sales, expenses, products, openDebtsByCustomer, period, activeRate, now],
  );

  const periodSales = Array.isArray(summary.periodSales) ? summary.periodSales : [];
  const periodExpenses = Array.isArray(summary.periodExpenses) ? summary.periodExpenses : [];
  const comparison = summary.comparison || {};

  const drawer = useMemo(
    () => computeCashDrawerBreakdown(sales, settings, period, activeRate, now) || {},
    [sales, settings, period, activeRate, now],
  );

  const drawerList = Array.isArray(drawer.list) ? drawer.list : [];
  const pagoMovilAccounts = Array.isArray(drawer.pagoMovilAccounts) ? drawer.pagoMovilAccounts : [];
  const rateSplit = drawer.rateSplit || {
    bcv: { count: 0, usd: 0, bs: 0 },
    paralelo: { count: 0, usd: 0, bs: 0 },
    weightedAvgRate: activeRate || 0,
    bcvPct: 0,
    paraleloPct: 0,
  };

  const trendAndHours = useMemo(
    () => computeDailyTrendAndHours(sales, period, activeRate, now) || {},
    [sales, period, activeRate, now],
  );

  const dailySeries = Array.isArray(trendAndHours.dailySeries) ? trendAndHours.dailySeries : [];
  const dayParts = Array.isArray(trendAndHours.dayParts) ? trendAndHours.dayParts : [];
  const peakHour = trendAndHours.peakHour || null;

  const productStats = useMemo(
    () => computeProductAnalytics(periodSales, products, activeRate) || {},
    [periodSales, products, activeRate],
  );

  const topByRevenue = Array.isArray(productStats.topByRevenue) ? productStats.topByRevenue : [];
  const topByProfit = Array.isArray(productStats.topByProfit) ? productStats.topByProfit : [];
  const stagnantProducts = Array.isArray(productStats.stagnantProducts)
    ? productStats.stagnantProducts
    : [];

  const customerStats = useMemo(
    () =>
      computeCustomerAndDebtAnalytics(periodSales, openDebtsByCustomer, activeRate, now) || {},
    [periodSales, openDebtsByCustomer, activeRate, now],
  );

  const topCustomers = Array.isArray(customerStats.topCustomers) ? customerStats.topCustomers : [];
  const debtAging = customerStats.debtAging || {};
  const agingBuckets = Array.isArray(debtAging.buckets) ? debtAging.buckets : [];
  const oldestCustomers = Array.isArray(debtAging.oldestCustomers)
    ? debtAging.oldestCustomers
    : [];

  // Alertas de inventario
  const lowStockItems = useMemo(() => {
    const byId = new Map(activeProducts.map((p) => [p.id, p]));
    return activeProducts
      .map((p) => p.isCombo ? { ...p, stockUnidades: computeComboEffectiveStock(p, byId) } : p)
      .filter((p) => Number(p.stockUnidades || 0) <= Number(p.stockMinimo ?? 5))
      .sort((a, b) => Number(a.stockUnidades || 0) - Number(b.stockUnidades || 0));
  }, [activeProducts]);

  const zeroPriceItems = useMemo(
    () => activeProducts.filter((p) => Number(p.precioUnidadUsd || 0) <= 0),
    [activeProducts],
  );

  const periodLabel = PERIODS.find((p) => p.id === period)?.label || 'Hoy';

  const whatsappReport = useMemo(() => {
    try {
      return (
        buildDailyCloseWhatsAppReport({
          businessName: settings?.businessName || 'Bodeguita Rosita',
          periodLabel,
          summary,
          drawer,
          productStats,
          lowStockCount: lowStockItems.length,
          zeroPriceCount: zeroPriceItems.length,
          activeRate,
          now,
        }) || ''
      );
    } catch {
      return '';
    }
  }, [
    settings?.businessName,
    periodLabel,
    summary,
    drawer,
    productStats,
    lowStockItems.length,
    zeroPriceItems.length,
    activeRate,
    now,
  ]);

  const activeDay = useMemo(() => {
    if (dailySeries.length === 0) return null;
    if (selectedDayKey) {
      const found = dailySeries.find((d) => d.dateKey === selectedDayKey);
      if (found) return found;
    }
    for (let i = dailySeries.length - 1; i >= 0; i -= 1) {
      if (Number(dailySeries[i]?.salesUsd || 0) > 0) return dailySeries[i];
    }
    return dailySeries[dailySeries.length - 1];
  }, [dailySeries, selectedDayKey]);

  const maxDailySales = useMemo(() => {
    const reported = Number(trendAndHours.maxDailySalesUsd || 0);
    const localMax = dailySeries.reduce(
      (acc, item) => Math.max(acc, Number(item?.salesUsd || 0)),
      0,
    );
    return Math.max(reported, localMax, 0);
  }, [trendAndHours.maxDailySalesUsd, dailySeries]);

  const topProductsList = topMetric === 'profit' ? topByProfit : topByRevenue;
  const maxTopValue = useMemo(() => {
    if (topProductsList.length === 0) return 1;
    const peak = topProductsList.reduce((acc, item) => {
      const val = Number((topMetric === 'profit' ? item?.profitUsd : item?.revenueUsd) || 0);
      return Math.max(acc, val);
    }, 0);
    return peak > 0 ? peak : 1;
  }, [topProductsList, topMetric]);

  const totalMixRevenue = round2(
    Number(summary.unitRevenueUsd || 0) + Number(summary.boxRevenueUsd || 0),
  );
  const unitMixPct =
    totalMixRevenue > 0
      ? Math.round((Number(summary.unitRevenueUsd || 0) / totalMixRevenue) * 100)
      : 0;
  const boxMixPct = totalMixRevenue > 0 ? Math.max(0, 100 - unitMixPct) : 0;

  const bcvPct = Math.max(0, Math.min(100, Number(rateSplit.bcvPct || 0)));
  const paraleloPct = Math.max(0, Math.min(100, Number(rateSplit.paraleloPct || 0)));
  const hasRateSplitData =
    Number(rateSplit.bcv?.count || 0) > 0 || Number(rateSplit.paralelo?.count || 0) > 0;

  const handleCopyClose = async () => {
    if (!whatsappReport) return;
    let success = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(whatsappReport);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = whatsappReport;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        success = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleShareClosePng = async () => {
    if (exportingPng) return;
    setExportError('');
    setExportingPng(true);
    try {
      const businessName = settings?.businessName || 'Bodeguita Rosita';
      const blob = await renderDailyClosePngBlob({
        businessName,
        periodLabel,
        summary,
        drawer,
        activeRate,
        now,
      });
      const dateStamp = currentCaracasDate(now);
      const safePeriod =
        String(period || 'hoy')
          .replace(/[^a-z0-9_-]+/gi, '-')
          .toLowerCase() || 'hoy';
      const filename = `cierre-${safePeriod}-${dateStamp}.png`;
      await shareOrDownloadPng(
        blob,
        filename,
        `Cierre de Caja - ${businessName} (${periodLabel})`,
        `Resumen financiero y arqueo de caja (${periodLabel})`,
      );
    } catch (err) {
      setExportError(String(err?.message || 'No se pudo generar la imagen PNG del cierre.'));
    } finally {
      setExportingPng(false);
    }
  };

  const handleExport = async () => {
    if (!canExportExcel || typeof exportSalesExcel !== 'function' || exporting) return;
    setExportError('');
    setExporting(true);
    try {
      await exportSalesExcel(periodSales, periodExpenses, {
        ...settings,
        bcvRate: activeRate || settings?.rateBcv,
      });
    } catch (err) {
      setExportError(String(err?.message || 'No se pudo exportar el cierre a Excel.'));
    } finally {
      setExporting(false);
    }
  };

  const salesCountDisplay = summary.txCount ?? periodSales.length;
  const salesUsd = Number(summary.salesUsd || 0);
  const salesBs = Number(summary.salesBs || 0);
  const costUsd = Number(summary.costUsd || 0);
  const grossProfitUsd = Number(summary.grossProfitUsd || 0);
  const grossMarginPct = Number(summary.grossMarginPct || 0);
  const expensesUsd = Number(summary.expensesUsd || 0);
  const expensesBs = Number(summary.expensesBs || 0);
  const netProfitUsd = Number(summary.netProfitUsd || 0);
  const totalPendingDebtUsd = Number(summary.totalPendingDebtUsd || 0);
  const invCostUsd = Number(summary.invCostUsd || 0);
  const invRetailUsd = Number(summary.invRetailUsd || 0);
  const avgTicketUsd = Number(summary.avgTicketUsd || 0);
  const avgItemsPerTicket = Number(summary.avgItemsPerTicket || 0);
  const unitsSoldCount = Number(summary.unitsSoldCount || 0);

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Resumen Financiero y Caja</h1>
          <p className="page-subtitle">
            {salesCountDisplay} ventas · {periodExpenses.length} gastos en el periodo seleccionado
          </p>
        </div>

        <div className="dashboard-header-controls">
          <div className="pills-row" style={{ paddingBottom: 0 }}>
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`pill accent ${period === p.id ? 'active' : ''}`}
                onClick={() => {
                  setPeriod(p.id);
                  setSelectedDayKey(null);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="dashboard-actions">
            {canClose && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setClosingOpen(true)}>
                <Wallet size={15} /> Cerrar caja
              </button>
            )}
            <button
              type="button"
              className={`btn btn-sm ${copied ? 'btn-success' : 'btn-outline'}`}
              onClick={handleCopyClose}
              disabled={!whatsappReport}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copiado' : 'Copiar cierre'}</span>
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleShareClosePng}
              disabled={exportingPng}
            >
              <ImageIcon size={14} />
              <span>{exportingPng ? 'Generando PNG...' : 'Imagen PNG'}</span>
            </button>

            <a
              className="btn btn-success btn-sm"
              href={
                whatsappReport
                  ? `https://wa.me/?text=${encodeURIComponent(whatsappReport)}`
                  : '#'
              }
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!whatsappReport}
              onClick={(e) => {
                if (!whatsappReport) e.preventDefault();
              }}
            >
              <Share2 size={14} />
              <span>WhatsApp</span>
            </a>

            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={handleExport}
              disabled={!canExportExcel || exporting}
              title={!canExportExcel ? 'Solo administrador' : 'Exportar cierre a Excel (.xlsx)'}
            >
              {!canExportExcel ? <Lock size={14} /> : <Download size={14} />}
              <span>{exporting ? 'Exportando...' : 'Exportar cierre Excel'}</span>
            </button>
          </div>
        </div>
      </div>

      {exportError && (
        <div className="alert alert-danger">
          <div className="alert-content">
            <AlertTriangle size={16} />
            <span>{exportError}</span>
          </div>
        </div>
      )}

      {/* KPIs principales */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Ventas del periodo</span>
            <DollarSign size={15} color="var(--accent)" />
          </div>
          <div className="kpi-value">{formatUsd(salesUsd)}</div>
          {comparison.hasPrevious && renderDeltaBadge(comparison.salesDeltaPct, comparison.previousLabel)}
          <div className="kpi-sub">{formatBs(salesBs)}</div>
          <div className="kpi-sub-secondary mono">
            {salesCountDisplay} ventas · Prom {formatUsd(avgTicketUsd)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Ganancia bruta</span>
            <TrendingUp size={15} color="var(--success)" />
          </div>
          <div
            className="kpi-value"
            style={{ color: grossProfitUsd >= 0 ? 'var(--success)' : 'var(--danger)' }}
          >
            {formatUsd(grossProfitUsd)}
          </div>
          <div className="kpi-sub">
            Margen: {grossMarginPct.toFixed(1)}% · Costo {formatUsd(costUsd)}
          </div>
          <div className="kpi-sub-secondary mono">
            {unitsSoldCount} uds · {avgItemsPerTicket.toFixed(1)} items/ticket
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Gastos operativos</span>
            <Wallet size={15} color="var(--danger)" />
          </div>
          <div className="kpi-value">{formatUsd(expensesUsd)}</div>
          <div className="kpi-sub">{formatBs(expensesBs)}</div>
          <div className="kpi-sub-secondary mono">
            {periodExpenses.length}{' '}
            {periodExpenses.length === 1 ? 'gasto registrado' : 'gastos registrados'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Utilidad neta</span>
            <BarChart3 size={15} color="var(--ink)" />
          </div>
          <div
            className="kpi-value"
            style={{
              color: netProfitUsd >= 0 ? 'var(--success)' : 'var(--danger)',
            }}
          >
            {formatUsd(netProfitUsd)}
          </div>
          {comparison.hasPrevious && renderDeltaBadge(comparison.netDeltaPct, comparison.previousLabel)}
          <div className="kpi-sub">{formatBs(round2(netProfitUsd * activeRate))}</div>
          {comparison.hasPrevious && (
            <div className="kpi-sub-secondary mono">
              Ant.: {formatUsd(comparison.prevNetProfitUsd || 0)}
            </div>
          )}
        </div>
      </div>

      {/* Secondary KPIs: Fiados + Inventario */}
      <div className="cards-grid-2">
        <div className="card card-pad row-between">
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)' }}>
              Fiados por cobrar (acumulado)
            </div>
            <div
              className="mono"
              style={{
                fontSize: 22,
                fontWeight: 800,
                color: totalPendingDebtUsd > 0 ? 'var(--danger)' : 'var(--success)',
                marginTop: 4,
              }}
            >
              {formatUsd(totalPendingDebtUsd)}
            </div>
            <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {formatBs(round2(totalPendingDebtUsd * activeRate))} · {openDebtsByCustomer.length}{' '}
              clientes
            </div>
          </div>

          {typeof onGoTab === 'function' && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onGoTab('debts')}
            >
              <Users size={14} />
              <span>Ver fiados</span>
            </button>
          )}
        </div>

        <div className="card card-pad row-between">
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)' }}>
              Valoracion de inventario ({activeProducts.length} items)
            </div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
              {formatUsd(invRetailUsd)}
            </div>
            <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Valor a costo: {formatUsd(invCostUsd)}
            </div>
          </div>

          {typeof onGoTab === 'function' && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onGoTab('inventory')}
            >
              <Package size={14} />
              <span>Inventario</span>
            </button>
          )}
        </div>
      </div>

      {/* Ritmo de caja y horarios */}
      <div className="dashboard-section-head">
        <h2 className="dashboard-section-title">
          <Activity size={16} color="var(--accent)" />
          <span>Ritmo de caja y horarios</span>
        </h2>
        <span className="dashboard-section-sub">
          Tendencia diaria, franjas horarias, empaque y tasas
        </span>
      </div>

      <div className="dashboard-split">
        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <BarChart3 size={17} color="var(--accent)" />
              <span>Ventas diarias</span>
            </h3>
            <span className="badge mono">
              {dailySeries.length > 0 ? `Ultimos ${dailySeries.length} dias` : 'Sin rango'}
            </span>
          </div>

          {dailySeries.length === 0 ? (
            <div style={{ color: 'var(--ink-muted)', fontSize: 13, padding: '18px 0' }}>
              Sin datos diarios para mostrar.
            </div>
          ) : (
            <>
              <div className="vchart-scroll">
                <div className="vchart-bars">
                  {dailySeries.map((day) => {
                    const salesVal = Number(day.salesUsd || 0);
                    const pct =
                      maxDailySales > 0 && salesVal > 0
                        ? Math.max(8, Math.round((salesVal / maxDailySales) * 100))
                        : 0;
                    const isSelected = activeDay?.dateKey === day.dateKey;
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        className={`vchart-col ${isSelected ? 'active' : ''}`}
                        onClick={() => setSelectedDayKey(day.dateKey)}
                        title={`${day.label}: ${formatUsd(salesVal)} (${day.txCount || 0} ops)`}
                      >
                        <span className="vchart-val">
                          {salesVal > 0 ? formatCompactUsd(salesVal) : ''}
                        </span>
                        <div className="vchart-bar-wrap">
                          <div
                            className={`vchart-bar ${salesVal <= 0 ? 'empty' : ''}`}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <span className="vchart-label">{day.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeDay && (
                <div className="vchart-detail">
                  <div>
                    <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{activeDay.label}</span>
                    <span style={{ color: 'var(--ink-muted)', marginLeft: 8 }}>
                      {activeDay.txCount || 0} ops
                    </span>
                  </div>
                  <div className="row-gap mono" style={{ gap: 12 }}>
                    <span>
                      Ventas: <strong>{formatUsd(activeDay.salesUsd || 0)}</strong>
                    </span>
                    <span style={{ color: 'var(--success)' }}>
                      Ganancia: <strong>{formatUsd(activeDay.profitUsd || 0)}</strong>
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="card card-pad stack-md" style={{ gap: 12 }}>
          <div className="peak-hour-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Clock size={16} color="var(--accent)" />
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent-hover)' }}>
                  Hora pico de ventas
                </div>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink)' }}>
                  {peakHour && Number(peakHour.txCount || 0) > 0
                    ? peakHour.label
                    : 'Sin ventas en el periodo'}
                </div>
              </div>
            </div>
            {peakHour && Number(peakHour.txCount || 0) > 0 && (
              <div className="mono" style={{ textAlign: 'right', fontSize: 12.5 }}>
                <div style={{ fontWeight: 800 }}>{formatUsd(peakHour.salesUsd || 0)}</div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {peakHour.txCount || 0} ops
                </div>
              </div>
            )}
          </div>

          <div className="stack-sm" style={{ gap: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>
              Franjas del dia
            </div>
            {dayParts.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                Sin movimientos registrados por horario.
              </div>
            ) : (
              dayParts.map((part) => {
                const partPct = Math.max(0, Math.min(100, Math.round(Number(part.pct || 0))));
                const barWidth = Number(part.salesUsd || 0) > 0 ? Math.max(4, partPct) : 0;
                return (
                  <div key={part.id}>
                    <div className="row-between" style={{ fontSize: 12, marginBottom: 4 }}>
                      <span>
                        <strong>{part.label}</strong>{' '}
                        <span style={{ color: 'var(--ink-muted)', fontSize: 11 }}>
                          {part.rangeLabel}
                        </span>
                      </span>
                      <span className="mono" style={{ fontSize: 11.5 }}>
                        {part.txCount || 0} ops · <strong>{formatUsd(part.salesUsd || 0)}</strong> (
                        {partPct}%)
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${barWidth}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="analytics-subblock">
            <div className="analytics-subblock-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Layers size={14} color="var(--ink-secondary)" />
                <span>Mezcla Unidad vs Caja</span>
              </span>
              <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                {formatUsd(totalMixRevenue)}
              </span>
            </div>

            <div className="mix-bar-track">
              {totalMixRevenue > 0 && (
                <>
                  <div className="mix-bar-unit" style={{ width: `${unitMixPct}%` }} />
                  <div className="mix-bar-box" style={{ width: `${boxMixPct}%` }} />
                </>
              )}
            </div>

            <div className="split-mini-grid">
              <div className="split-mini-card">
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-hover)' }}>
                  Por unidad ({unitMixPct}%)
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 800 }}>
                  {formatUsd(summary.unitRevenueUsd || 0)}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {summary.unitLinesCount || 0} lineas
                </span>
              </div>

              <div className="split-mini-card">
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink)' }}>
                  Por caja ({boxMixPct}%)
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 800 }}>
                  {formatUsd(summary.boxRevenueUsd || 0)}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {summary.boxLinesCount || 0} lineas
                </span>
              </div>
            </div>
          </div>

          <div className="analytics-subblock">
            <div className="analytics-subblock-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Percent size={14} color="var(--success)" />
                <span>Tasas BCV vs Paralelo / USDT</span>
              </span>
              <span className="badge mono">
                Prom. pond: {formatBs(Number(rateSplit.weightedAvgRate || activeRate || 0))}
              </span>
            </div>

            {hasRateSplitData && (
              <div className="mix-bar-track">
                <div className="mix-bar-bcv" style={{ width: `${bcvPct}%` }} />
                <div className="mix-bar-paralelo" style={{ width: `${paraleloPct}%` }} />
              </div>
            )}

            <div className="split-mini-grid">
              <div className="split-mini-card">
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--success)' }}>
                  BCV ({bcvPct.toFixed(1)}%)
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 800 }}>
                  {formatUsd(rateSplit.bcv?.usd || 0)}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {rateSplit.bcv?.count || 0} ops · {formatBs(rateSplit.bcv?.bs || 0)}
                </span>
              </div>

              <div className="split-mini-card">
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-hover)' }}>
                  Paralelo / USDT ({paraleloPct.toFixed(1)}%)
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 800 }}>
                  {formatUsd(rateSplit.paralelo?.usd || 0)}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {rateSplit.paralelo?.count || 0} ops · {formatBs(rateSplit.paralelo?.bs || 0)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Arqueo de Caja + Pago Movil por cuenta */}
      <div className="card card-pad">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h2 className="card-title" style={{ margin: 0 }}>
            <DollarSign size={17} color="var(--accent)" />
            <span>Arqueo de caja (ingresos cobrados)</span>
          </h2>
          <div className="mono" style={{ textAlign: 'right' }}>
            <span style={{ fontWeight: 800, fontSize: 15 }}>
              {formatUsd(drawer.totalCollectedUsd || 0)}
            </span>
            <span style={{ color: 'var(--ink-muted)', fontSize: 12, marginLeft: 8 }}>
              {formatBs(drawer.totalCollectedBs || 0)}
            </span>
          </div>
        </div>

        <div className="table-wrap" style={{ boxShadow: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Metodo</th>
                <th style={{ textAlign: 'right' }}>Ops</th>
                <th style={{ textAlign: 'right' }}>USD</th>
                <th style={{ textAlign: 'right' }}>Bs</th>
              </tr>
            </thead>
            <tbody>
              {drawerList.map((row) => (
                <tr key={row.id}>
                  <td style={{ fontWeight: 600 }}>{row.label}</td>
                  <td className="mono" style={{ textAlign: 'right', color: 'var(--ink-muted)' }}>
                    {row.count}
                  </td>
                  <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>
                    {formatUsd(row.usd)}
                  </td>
                  <td className="mono" style={{ textAlign: 'right', color: 'var(--ink-secondary)' }}>
                    {formatBs(row.bs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pm-accounts-block">
          <div className="row-between">
            <h3 className="card-title" style={{ margin: 0, fontSize: 13.5 }}>
              <Smartphone size={15} color="var(--accent)" />
              <span>Pago Movil por cuenta (Mama y Papa)</span>
            </h3>
            <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {pagoMovilAccounts.reduce((acc, a) => acc + Number(a.count || 0), 0)} ops
            </span>
          </div>

          {pagoMovilAccounts.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 8 }}>
              Sin cuentas de Pago Movil configuradas.
            </div>
          ) : (
            <div className="pm-accounts-grid">
              {pagoMovilAccounts.map((acc) => {
                const hasAmount = Number(acc.usd || 0) > 0 || Number(acc.bs || 0) > 0;
                const bankPhone = [acc.bank, acc.phone].filter(Boolean).join(' · ');
                return (
                  <div
                    key={acc.id || acc.label}
                    className={`pm-account-card ${hasAmount ? 'has-amount' : ''}`}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--ink)' }}>
                          {acc.label || 'Cuenta'}
                        </span>
                        <span className="badge mono">{acc.count || 0} ops</span>
                      </div>
                      <div className="mono truncate" style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 3 }}>
                        {bankPhone || 'Sin telefono configurado'}
                      </div>
                      {acc.cedula && (
                        <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          CI {acc.cedula}
                        </div>
                      )}
                    </div>

                    <div className="mono" style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--ink)' }}>
                        {formatUsd(acc.usd || 0)}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                        {formatBs(acc.bs || 0)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {canClose && <CashClosingHistory />}
      {canClose && closingOpen && <CashClosingModal onClose={() => setClosingOpen(false)} />}

      {/* Productos (Rentabilidad y Rotacion) */}
      <div className="dashboard-section-head">
        <h2 className="dashboard-section-title">
          <Award size={16} color="var(--accent)" />
          <span>Productos (Rentabilidad y Rotacion)</span>
        </h2>
        <span className="dashboard-section-sub">
          Lideres por ingreso o margen y capital sin movimiento
        </span>
      </div>

      <div className="cards-grid-2">
        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <TrendingUp size={17} color="var(--accent)" />
              <span>Top productos</span>
            </h3>

            <div className="segmented-switch" role="tablist" aria-label="Orden de top productos">
              <button
                type="button"
                role="tab"
                aria-selected={topMetric === 'revenue'}
                className={`segmented-btn ${topMetric === 'revenue' ? 'active' : ''}`}
                onClick={() => setTopMetric('revenue')}
              >
                Por Ingresos
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={topMetric === 'profit'}
                className={`segmented-btn ${topMetric === 'profit' ? 'active' : ''}`}
                onClick={() => setTopMetric('profit')}
              >
                Por Ganancia
              </button>
            </div>
          </div>

          {topProductsList.length === 0 ? (
            <div style={{ color: 'var(--ink-muted)', fontSize: 13, padding: '18px 0' }}>
              Sin ventas registradas en este periodo.
            </div>
          ) : (
            <div className="stack-sm" style={{ gap: 12 }}>
              {topProductsList.map((item) => {
                const metricVal = Number(
                  (topMetric === 'profit' ? item.profitUsd : item.revenueUsd) || 0,
                );
                const pct =
                  metricVal > 0 ? Math.max(4, Math.round((metricVal / maxTopValue) * 100)) : 4;
                const marginVal = Math.round(Number(item.marginPct || 0));

                return (
                  <div key={item.id || item.name}>
                    <div className="row-between" style={{ fontSize: 13, marginBottom: 4, gap: 6 }}>
                      <span className="truncate" style={{ fontWeight: 600, maxWidth: '58%' }}>
                        {item.name}
                      </span>
                      <span className="row-gap" style={{ gap: 6 }}>
                        <span
                          className={`badge mono ${marginVal < 0 ? 'badge-danger' : 'badge-success'}`}
                          style={{ fontSize: 10.5 }}
                        >
                          {marginVal}%
                        </span>
                        <span className="mono" style={{ fontSize: 13, fontWeight: 800 }}>
                          {formatUsd(metricVal)}
                        </span>
                      </span>
                    </div>

                    <div className="bar-track">
                      <div
                        className={`bar-fill ${topMetric === 'profit' ? 'success' : ''}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div
                      className="row-between mono"
                      style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}
                    >
                      <span>{item.units || 0} uds vendidas</span>
                      <span>
                        {topMetric === 'profit'
                          ? `Ingreso: ${formatUsd(item.revenueUsd || 0)}`
                          : `Ganancia est.: ${formatUsd(item.profitUsd || 0)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <PauseCircle size={17} color="var(--warning)" />
              <span>Productos sin movimiento (capital detenido)</span>
            </h3>
            {typeof onGoTab === 'function' && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onGoTab('inventory')}
              >
                <span>Inventario</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>

          <div className="stagnant-banner">
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--warning)' }}>
                Capital detenido a costo
              </div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: 'var(--ink)' }}>
                {formatUsd(productStats.totalStagnantCostUsd || 0)}
              </div>
            </div>
            <span className="badge badge-warning mono">
              {stagnantProducts.length} con stock sin ventas
            </span>
          </div>

          {stagnantProducts.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--success)', fontWeight: 600 }}>
              Todos los productos con stock tuvieron rotacion en el periodo.
            </div>
          ) : (
            <div>
              {stagnantProducts.slice(0, 8).map((p) => (
                <div key={p.id || p.name} className="list-row-clean">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="truncate" style={{ fontWeight: 600 }}>
                      {p.name}
                    </div>
                    {p.category && (
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{p.category}</div>
                    )}
                  </div>
                  <div className="row-gap" style={{ gap: 8, flexShrink: 0 }}>
                    <span className="badge mono">{Number(p.stockUnidades || 0)} uds</span>
                    <span className="mono" style={{ fontWeight: 700, fontSize: 12.5 }}>
                      {formatUsd(p.stockCostUsd || 0)}
                    </span>
                  </div>
                </div>
              ))}
              {stagnantProducts.length > 8 && (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 6 }}>
                  y {stagnantProducts.length - 8} productos mas sin movimiento.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Clientes en caja y antiguedad de fiados */}
      <div className="dashboard-section-head">
        <h2 className="dashboard-section-title">
          <Users size={16} color="var(--accent)" />
          <span>Clientes en caja y antiguedad de fiados</span>
        </h2>
        <span className="dashboard-section-sub">
          Fidelidad del periodo y vencimiento de cuentas por cobrar
        </span>
      </div>

      <div className="cards-grid-2">
        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <Users size={17} color="var(--accent)" />
              <span>Clientes frecuentes del periodo</span>
            </h3>
            <span className="badge badge-accent mono">
              {Math.round(Number(customerStats.namedCustomerSharePct || 0))}% con nombre
            </span>
          </div>

          <div className="split-mini-grid" style={{ marginBottom: 12 }}>
            <div className="split-mini-card">
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-muted)' }}>
                Clientes identificados
              </span>
              <span className="mono" style={{ fontSize: 15, fontWeight: 800 }}>
                {customerStats.namedSalesCount || 0} ventas
              </span>
            </div>
            <div className="split-mini-card">
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-muted)' }}>
                Contado rapido
              </span>
              <span className="mono" style={{ fontSize: 15, fontWeight: 800 }}>
                {customerStats.walkInSalesCount || 0} ventas
              </span>
            </div>
          </div>

          {topCustomers.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '8px 0' }}>
              Sin clientes identificados con compras en este periodo.
            </div>
          ) : (
            <div>
              {topCustomers.map((c) => (
                <div key={c.key || c.name} className="list-row-clean">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="truncate" style={{ fontWeight: 600 }}>
                      {c.name}
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      {c.visits || 0} {(c.visits || 0) === 1 ? 'visita' : 'visitas'} · Prom{' '}
                      {formatUsd(c.avgTicketUsd || 0)}
                      {c.phone ? ` · ${c.phone}` : ''}
                    </div>
                  </div>
                  <span className="mono" style={{ fontWeight: 800, fontSize: 13, flexShrink: 0 }}>
                    {formatUsd(c.totalUsd || 0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <Clock size={17} color="var(--danger)" />
              <span>Antiguedad de fiados</span>
            </h3>
            {typeof onGoTab === 'function' && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onGoTab('debts')}
              >
                <span>Ver fiados</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>

          {agingBuckets.length > 0 && (
            <div className="aging-buckets-grid">
              {agingBuckets.map((bucket, idx) => {
                const toneCls = resolveAgingToneClass(bucket.tone, bucket.id, idx);
                return (
                  <div key={bucket.id || bucket.label} className={`aging-bucket ${toneCls}`}>
                    <span style={{ fontSize: 11, fontWeight: 700 }}>{bucket.label}</span>
                    <span className="mono" style={{ fontSize: 14.5, fontWeight: 800 }}>
                      {formatUsd(bucket.usd || 0)}
                    </span>
                    <span className="mono" style={{ fontSize: 10.5 }}>
                      {bucket.count || 0} {(bucket.count || 0) === 1 ? 'fiado' : 'fiados'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {oldestCustomers.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--success)', fontWeight: 600 }}>
              No hay cuentas por cobrar pendientes.
            </div>
          ) : (
            <div>
              {oldestCustomers.map((c) => {
                const days = Number(c.maxAgeDays || 0);
                const badgeCls = days >= 8 ? 'badge-danger' : days >= 4 ? 'badge-warning' : '';
                return (
                  <div key={c.customerKey || c.customerName} className="list-row-clean">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="truncate" style={{ fontWeight: 600 }}>
                        {c.customerName}
                      </div>
                      {c.customerPhone && (
                        <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {c.customerPhone}
                        </div>
                      )}
                    </div>
                    <div className="row-gap" style={{ gap: 8, flexShrink: 0 }}>
                      <span className={`badge mono ${badgeCls}`}>{days} dias</span>
                      <span
                        className="mono"
                        style={{ fontWeight: 800, fontSize: 13, color: 'var(--danger)' }}
                      >
                        {formatUsd(c.totalDueUsd || 0)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Alertas de reposicion y sin precio */}
      <div className="cards-grid-2">
        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              <AlertTriangle size={17} color="var(--warning)" />
              <span>Alertas de reposicion ({lowStockItems.length})</span>
            </h2>
            {typeof onGoTab === 'function' && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onGoTab('inventory')}
              >
                <span>Reponer</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>

          {lowStockItems.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              Todo el catalogo tiene stock sobre el minimo.
            </div>
          ) : (
            <div className="stack-sm">
              {lowStockItems.slice(0, 8).map((p) => (
                <div
                  key={p.id}
                  className="row-between"
                  style={{
                    padding: '6px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: 13,
                  }}
                >
                  <span className="truncate" style={{ maxWidth: '72%', fontWeight: 500 }}>
                    {p.name || p.nombre}
                  </span>
                  <span
                    className={`badge mono ${
                      Number(p.stockUnidades || 0) <= 0 ? 'badge-danger' : 'badge-warning'
                    }`}
                  >
                    {Number(p.stockUnidades || 0)} {p.isCombo ? 'combos' : 'uds'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              <DollarSign size={17} color="var(--accent)" />
              <span>Productos sin precio ($0) ({zeroPriceItems.length})</span>
            </h2>
            {typeof onGoTab === 'function' && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onGoTab('inventory')}
              >
                <span>Asignar</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>

          {zeroPriceItems.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--success)', fontWeight: 600 }}>
              Todos los productos tienen precio configurado.
            </div>
          ) : (
            <div className="stack-sm">
              {zeroPriceItems.slice(0, 8).map((p) => (
                <div
                  key={p.id}
                  className="row-between"
                  style={{
                    padding: '6px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: 13,
                  }}
                >
                  <span className="truncate" style={{ maxWidth: '75%', fontWeight: 500 }}>
                    {p.name || p.nombre}
                  </span>
                  <span className="badge badge-warning mono">$0.00</span>
                </div>
              ))}
              {zeroPriceItems.length > 8 && (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  y {zeroPriceItems.length - 8} productos mas sin precio.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
