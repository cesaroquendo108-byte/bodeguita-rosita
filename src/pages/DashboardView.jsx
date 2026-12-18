import { useMemo, useState } from 'react';
import {
  Download,
  DollarSign,
  TrendingUp,
  Wallet,
  Users,
  Package,
  AlertTriangle,
  BarChart3,
  ArrowRight,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd, round2 } from '../lib/rates.js';
import { exportSalesExcel } from '../lib/exportExcel.js';

const PERIODS = [
  { id: 'hoy', label: 'Hoy' },
  { id: '7d', label: '7 dias' },
  { id: 'mes', label: 'Mes' },
  { id: 'todo', label: 'Todo' },
];

const DRAWER_METHODS = [
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'pago_movil', label: 'Pago Movil' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'efectivo_bs', label: 'Efectivo Bs' },
  { id: 'punto', label: 'Punto de Venta' },
  { id: 'mixto', label: 'Pago Mixto' },
];

function isInPeriod(isoDate, periodId) {
  if (periodId === 'todo') return true;
  if (!isoDate) return false;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;

  const now = new Date();
  if (periodId === 'hoy') {
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }
  if (periodId === '7d') {
    const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return d >= cutoff;
  }
  if (periodId === 'mes') {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  return true;
}

export default function DashboardView({ onGoTab }) {
  const {
    sales = [],
    expenses = [],
    products = [],
    settings = {},
    activeRate = 0,
    openDebtsByCustomer = [],
  } = useStore();

  const [period, setPeriod] = useState('hoy');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const activeProducts = useMemo(
    () => products.filter((p) => p?.activo !== false),
    [products],
  );

  const periodSales = useMemo(
    () => sales.filter((s) => s && s.status !== 'anulada' && isInPeriod(s.createdAt, period)),
    [sales, period],
  );

  const periodExpenses = useMemo(
    () => expenses.filter((e) => e && isInPeriod(e.createdAt || e.date, period)),
    [expenses, period],
  );

  const financialStats = useMemo(() => {
    let salesUsd = 0;
    let salesBs = 0;
    let costUsd = 0;

    for (const s of periodSales) {
      const sTotal = Number(s.totalUsd || 0);
      const sRate = Number(s.rateApplied || activeRate || 0);
      salesUsd += sTotal;
      salesBs += Number(s.totalBs || sTotal * sRate);

      const items = Array.isArray(s.items) ? s.items : [];
      for (const it of items) {
        costUsd += Number(it.unitCostUsd || 0) * Number(it.qty || 0);
      }
    }

    salesUsd = round2(salesUsd);
    salesBs = round2(salesBs);
    costUsd = round2(costUsd);
    const grossProfitUsd = round2(salesUsd - costUsd);

    const expensesUsd = round2(
      periodExpenses.reduce((acc, e) => acc + Number(e.amountUsd || 0), 0),
    );
    const expensesBs = round2(
      periodExpenses.reduce(
        (acc, e) => acc + Number(e.amountBs || Number(e.amountUsd || 0) * activeRate),
        0,
      ),
    );

    const netProfitUsd = round2(grossProfitUsd - expensesUsd);
    const totalPendingDebtUsd = round2(
      openDebtsByCustomer.reduce((acc, grp) => acc + Number(grp.totalDueUsd || 0), 0),
    );

    let invCostUsd = 0;
    let invRetailUsd = 0;
    for (const p of activeProducts) {
      const stock = Number(p.stockUnidades || 0);
      const unitsBox = Math.max(1, Number(p.unidadesPorCaja || 1));
      const unitCost =
        Number(p.costoUnidadUsd || 0) > 0
          ? Number(p.costoUnidadUsd)
          : round2(Number(p.costoCajaUsd || 0) / unitsBox);
      const unitPrice = Number(p.precioUnidadUsd || 0);
      invCostUsd += stock * unitCost;
      invRetailUsd += stock * unitPrice;
    }

    return {
      salesUsd,
      salesBs,
      costUsd,
      grossProfitUsd,
      expensesUsd,
      expensesBs,
      netProfitUsd,
      totalPendingDebtUsd,
      invCostUsd: round2(invCostUsd),
      invRetailUsd: round2(invRetailUsd),
    };
  }, [periodSales, periodExpenses, openDebtsByCustomer, activeProducts, activeRate]);

  // Arqueo de Caja por metodo de pago (ingresos reales en el periodo)
  const cashDrawer = useMemo(() => {
    const totals = {};
    for (const m of DRAWER_METHODS) {
      totals[m.id] = { id: m.id, label: m.label, usd: 0, bs: 0, count: 0 };
    }

    for (const s of sales) {
      if (!s || s.status === 'anulada') continue;

      if (s.paymentMethod !== 'fiado') {
        if (!isInPeriod(s.createdAt, period)) continue;
        const rate = Number(s.rateApplied || s.rate || s.rateUsed || activeRate || 0);
        const validSplits =
          s.paymentMethod === 'mixto' && Array.isArray(s.paymentSplits)
            ? s.paymentSplits.filter(
                (sp) => Number(sp?.amountUsd || 0) > 0 || Number(sp?.amountBs || 0) > 0,
              )
            : [];

        if (s.paymentMethod === 'mixto' && validSplits.length > 0) {
          const usedMethods = new Set();
          for (const sp of validSplits) {
            const rawMethod = String(sp?.method || '').trim();
            const mKey = totals[rawMethod] && rawMethod !== 'mixto' ? rawMethod : 'efectivo_usd';
            const spUsdRaw = Number(sp?.amountUsd || 0);
            const spBsRaw = Number(sp?.amountBs || 0);
            const spUsd = spUsdRaw > 0 ? spUsdRaw : rate > 0 ? round2(spBsRaw / rate) : 0;
            const spBs = spBsRaw > 0 ? spBsRaw : round2(spUsd * rate);
            totals[mKey].usd = round2(totals[mKey].usd + spUsd);
            totals[mKey].bs = round2(totals[mKey].bs + spBs);
            usedMethods.add(mKey);
          }
          for (const mKey of usedMethods) {
            totals[mKey].count += 1;
          }
        } else {
          const mKey = totals[s.paymentMethod] ? s.paymentMethod : 'efectivo_usd';
          const amtUsd = Number(s.paidUsd ?? s.totalUsd ?? 0);
          totals[mKey].usd = round2(totals[mKey].usd + amtUsd);
          totals[mKey].bs = round2(totals[mKey].bs + amtUsd * rate);
          totals[mKey].count += 1;
        }
      } else {
        // Para fiados, sumar abonos registrados dentro del periodo
        const payList = Array.isArray(s.payments) ? s.payments : [];
        for (const pay of payList) {
          if (!isInPeriod(pay.createdAt, period)) continue;
          const mKey = totals[pay.method] ? pay.method : 'efectivo_usd';
          const amtUsd = Number(pay.amountUsd || 0);
          const rate = Number(pay.rateApplied || activeRate || 0);
          totals[mKey].usd = round2(totals[mKey].usd + amtUsd);
          totals[mKey].bs = round2(totals[mKey].bs + Number(pay.amountBs || amtUsd * rate));
          totals[mKey].count += 1;
        }
      }
    }

    const list = Object.values(totals).filter(
      (row) => row.id !== 'mixto' || row.usd > 0 || row.count > 0,
    );
    const totalCollectedUsd = round2(list.reduce((acc, r) => acc + r.usd, 0));
    const totalCollectedBs = round2(list.reduce((acc, r) => acc + r.bs, 0));
    return { list, totalCollectedUsd, totalCollectedBs };
  }, [sales, period, activeRate]);

  // Top productos mas vendidos
  const topProducts = useMemo(() => {
    const map = new Map();
    for (const s of periodSales) {
      const items = Array.isArray(s.items) ? s.items : [];
      for (const it of items) {
        const key = it.productId || it.productName;
        const prev = map.get(key) || {
          id: key,
          name: it.productName || 'Producto',
          units: 0,
          revenueUsd: 0,
        };
        const units = Number(it.unitsDeducted || it.qty || 0);
        prev.units += units;
        prev.revenueUsd = round2(prev.revenueUsd + Number(it.lineTotalUsd || 0));
        map.set(key, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenueUsd - a.revenueUsd || b.units - a.units)
      .slice(0, 7);
  }, [periodSales]);

  const maxTopRevenue = topProducts[0]?.revenueUsd || 1;

  // Alertas de inventario
  const lowStockItems = useMemo(
    () =>
      activeProducts
        .filter((p) => Number(p.stockUnidades || 0) <= Number(p.stockMinimo || 5))
        .sort((a, b) => Number(a.stockUnidades || 0) - Number(b.stockUnidades || 0)),
    [activeProducts],
  );

  const zeroPriceItems = useMemo(
    () => activeProducts.filter((p) => Number(p.precioUnidadUsd || 0) <= 0),
    [activeProducts],
  );

  const handleExport = async () => {
    if (typeof exportSalesExcel !== 'function' || exporting) return;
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

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Resumen Financiero y Caja</h1>
          <p className="page-subtitle">
            {periodSales.length} ventas · {periodExpenses.length} gastos en el periodo seleccionado
          </p>
        </div>

        <div className="row-gap">
          <div className="pills-row" style={{ paddingBottom: 0 }}>
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`pill accent ${period === p.id ? 'active' : ''}`}
                onClick={() => setPeriod(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-dark btn-sm"
            onClick={handleExport}
            disabled={exporting}
          >
            <Download size={14} />
            <span>{exporting ? 'Exportando...' : 'Exportar cierre Excel'}</span>
          </button>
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

      {/* KPIs */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Ventas del periodo</span>
            <DollarSign size={15} color="var(--accent)" />
          </div>
          <div className="kpi-value">{formatUsd(financialStats.salesUsd)}</div>
          <div className="kpi-sub">{formatBs(financialStats.salesBs)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Ganancia bruta</span>
            <TrendingUp size={15} color="var(--success)" />
          </div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatUsd(financialStats.grossProfitUsd)}
          </div>
          <div className="kpi-sub">Costo est: {formatUsd(financialStats.costUsd)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Gastos operativos</span>
            <Wallet size={15} color="var(--danger)" />
          </div>
          <div className="kpi-value">{formatUsd(financialStats.expensesUsd)}</div>
          <div className="kpi-sub">{formatBs(financialStats.expensesBs)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Utilidad neta</span>
            <BarChart3 size={15} color="var(--ink)" />
          </div>
          <div
            className="kpi-value"
            style={{
              color: financialStats.netProfitUsd >= 0 ? 'var(--success)' : 'var(--danger)',
            }}
          >
            {formatUsd(financialStats.netProfitUsd)}
          </div>
          <div className="kpi-sub">
            {formatBs(round2(financialStats.netProfitUsd * activeRate))}
          </div>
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
                color: financialStats.totalPendingDebtUsd > 0 ? 'var(--danger)' : 'var(--success)',
                marginTop: 4,
              }}
            >
              {formatUsd(financialStats.totalPendingDebtUsd)}
            </div>
            <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {formatBs(round2(financialStats.totalPendingDebtUsd * activeRate))} ·{' '}
              {openDebtsByCustomer.length} clientes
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
              {formatUsd(financialStats.invRetailUsd)}
            </div>
            <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Valor a costo: {formatUsd(financialStats.invCostUsd)}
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

      {/* Arqueo de Caja + Top Productos */}
      <div className="dashboard-split">
        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              <DollarSign size={17} color="var(--accent)" />
              <span>Arqueo de caja (ingresos cobrados)</span>
            </h2>
            <span className="mono" style={{ fontWeight: 800, fontSize: 15 }}>
              {formatUsd(cashDrawer.totalCollectedUsd)}
            </span>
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
                {cashDrawer.list.map((row) => (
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
        </div>

        <div className="card card-pad">
          <h2 className="card-title">
            <TrendingUp size={17} color="var(--accent)" />
            <span>Top productos mas vendidos</span>
          </h2>

          {topProducts.length === 0 ? (
            <div style={{ color: 'var(--ink-muted)', fontSize: 13, padding: '18px 0' }}>
              Sin ventas registradas en este periodo.
            </div>
          ) : (
            <div className="stack-sm" style={{ gap: 12 }}>
              {topProducts.map((item) => {
                const pct = Math.max(4, Math.round((item.revenueUsd / maxTopRevenue) * 100));
                return (
                  <div key={item.id}>
                    <div className="row-between" style={{ fontSize: 13, marginBottom: 4 }}>
                      <span className="truncate" style={{ fontWeight: 600, maxWidth: '62%' }}>
                        {item.name}
                      </span>
                      <span className="mono" style={{ fontSize: 12.5 }}>
                        <strong>{formatUsd(item.revenueUsd)}</strong> · {item.units} uds
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${pct}%` }} />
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
                    {Number(p.stockUnidades || 0)} uds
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
