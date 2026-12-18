import { useDeferredValue, useMemo, useState } from 'react';
import { Wallet, Plus, Trash2, Search, X, Check, AlertTriangle, ArrowUpDown } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd, round2, parseVeNumber } from '../lib/rates.js';
import { matchesSearchQuery } from '../lib/search.js';
import { can, ACTIONS } from '../lib/permissions.js';

const EXPENSE_CATEGORIES = ['Mercancia', 'Alquiler', 'Flete', 'Personal', 'Servicios', 'Otro'];

const EXPENSE_METHODS = [
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'pago_movil', label: 'Pago Movil' },
  { id: 'efectivo_bs', label: 'Efectivo Bs' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'punto', label: 'Punto de Venta' },
];

const METHOD_LABELS = Object.fromEntries(EXPENSE_METHODS.map((m) => [m.id, m.label]));

function numVe(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseVeNumber(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function ExpensesView() {
  const { expenses = [], activeRate = 0, addExpense, deleteExpense, role, isDemo } = useStore();
  const canDeleteExpense = can(role, ACTIONS.EXPENSE_DELETE, { isDemo });

  const [concept, setConcept] = useState('');
  const [category, setCategory] = useState('Mercancia');
  const [currency, setCurrency] = useState('USD');
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState('efectivo_usd');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [filterCat, setFilterCat] = useState('Todas');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const previewConverted = useMemo(() => {
    const val = numVe(amountInput);
    if (!Number.isFinite(val) || val <= 0 || activeRate <= 0) return null;
    if (currency === 'USD') {
      return { usd: round2(val), bs: round2(val * activeRate) };
    }
    return { usd: round2(val / activeRate), bs: round2(val) };
  }, [amountInput, currency, activeRate]);

  const sortedExpenses = useMemo(() => {
    const hasQuery = Boolean(String(deferredQuery || '').trim());
    return [...expenses]
      .filter((e) => {
        if (!e) return false;
        if (filterCat !== 'Todas' && e.category !== filterCat) return false;
        if (!hasQuery) return true;
        return matchesSearchQuery(
          [e.concept, e.category, e.notes, METHOD_LABELS[e.method]],
          deferredQuery,
        );
      })
      .sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      );
  }, [expenses, filterCat, deferredQuery]);

  const totals = useMemo(() => {
    const now = new Date();
    let totalUsd = 0;
    let totalBs = 0;
    let todayUsd = 0;
    let monthUsd = 0;

    for (const e of sortedExpenses) {
      const amtUsd = Number(e.amountUsd || 0);
      const amtBs = Number(e.amountBs || amtUsd * activeRate);
      totalUsd += amtUsd;
      totalBs += amtBs;

      const d = new Date(e.createdAt || '');
      if (!Number.isNaN(d.getTime())) {
        if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
          monthUsd += amtUsd;
          if (d.getDate() === now.getDate()) {
            todayUsd += amtUsd;
          }
        }
      }
    }

    return {
      totalUsd: round2(totalUsd),
      totalBs: round2(totalBs),
      todayUsd: round2(todayUsd),
      monthUsd: round2(monthUsd),
    };
  }, [sortedExpenses, activeRate]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const amt = numVe(amountInput);
    if (!concept.trim()) {
      setErrorMsg('Describe brevemente el concepto del gasto.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Ingresa un monto mayor a cero.');
      return;
    }

    setSubmitting(true);
    try {
      await addExpense({
        concept: concept.trim(),
        category,
        currencyEntered: currency.toLowerCase(),
        amountUsd: currency === 'USD' ? round2(amt) : undefined,
        amountBs: currency === 'BS' ? round2(amt) : undefined,
        rateApplied: activeRate,
        method,
        notes: notes.trim(),
      });

      setConcept('');
      setAmountInput('');
      setNotes('');
      setStatusMsg('Gasto registrado correctamente.');
    } catch (err) {
      setErrorMsg(String(err?.message || 'No se pudo guardar el gasto.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (expense) => {
    if (!canDeleteExpense) return;
    if (!window.confirm(`Eliminar gasto "${expense.concept}" (${formatUsd(expense.amountUsd)})?`)) {
      return;
    }
    await deleteExpense(expense.id);
    setStatusMsg('Gasto eliminado.');
  };

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Registro de Gastos</h1>
          <p className="page-subtitle">
            Control de compras de mercancia, fletes, alquiler y gastos operativos
          </p>
        </div>

        <div className="row-gap">
          <div className="card card-pad" style={{ padding: '8px 14px' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 600 }}>Hoy</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 800 }}>
              {formatUsd(totals.todayUsd)}
            </div>
          </div>
          <div className="card card-pad" style={{ padding: '8px 14px' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 600 }}>Mes</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 800 }}>
              {formatUsd(totals.monthUsd)}
            </div>
          </div>
          <div className="card card-pad" style={{ padding: '8px 14px' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 600 }}>Total listado</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--danger)' }}>
              {formatUsd(totals.totalUsd)}
            </div>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div className="alert alert-success">
          <div className="alert-content">
            <Check size={16} />
            <span>{statusMsg}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setStatusMsg('')}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Quick Form */}
      <form onSubmit={handleCreate} className="card card-pad stack-md">
        <div className="row-between">
          <h2 className="card-title" style={{ margin: 0 }}>
            <Wallet size={17} color="var(--accent)" />
            <span>Registrar nuevo gasto</span>
          </h2>
          <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            Tasa activa: {formatBs(Number(activeRate || 0))}
          </span>
        </div>

        {errorMsg && (
          <div className="alert alert-danger">
            <div className="alert-content">
              <AlertTriangle size={15} />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}

        <div className="form-grid-3">
          <div>
            <label className="field-label">Concepto *</label>
            <input
              type="text"
              className="input"
              placeholder="Ej. Flete de cajas o hielo/bolsas"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label">Categoria</label>
            <select
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Metodo de salida</label>
            <select
              className="select"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              {EXPENSE_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-grid-3" style={{ alignItems: 'end' }}>
          <div>
            <div className="row-between" style={{ marginBottom: 5 }}>
              <label className="field-label" style={{ margin: 0 }}>
                Monto ({currency}) *
              </label>
              <button
                type="button"
                className="btn btn-ghost btn-xs mono"
                onClick={() => setCurrency((c) => (c === 'USD' ? 'BS' : 'USD'))}
              >
                <ArrowUpDown size={11} />
                <span>Cambiar a {currency === 'USD' ? 'Bs' : 'USD'}</span>
              </button>
            </div>
            <input
              type="text"
              inputMode="decimal"
              className="input mono"
              placeholder={currency === 'USD' ? '0.00 USD' : '0.00 Bs'}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
            {previewConverted && (
              <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                {currency === 'USD'
                  ? `= ${formatBs(previewConverted.bs)}`
                  : `= ${formatUsd(previewConverted.usd)}`}
              </div>
            )}
          </div>

          <div>
            <label className="field-label">Nota opcional</label>
            <input
              type="text"
              className="input"
              placeholder="Proveedor, factura o detalle..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              <Plus size={16} />
              <span>{submitting ? 'Guardando...' : 'Guardar gasto'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filters */}
      <div className="stack-sm">
        <div className="row-gap">
          <div className="search-box" style={{ maxWidth: 360 }}>
            <Search size={16} className="search-box-icon" />
            <input
              type="text"
              className="input"
              placeholder="Buscar gasto por concepto o nota..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setQuery('')}
                aria-label="Limpiar"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="pills-row">
          <button
            type="button"
            className={`pill accent ${filterCat === 'Todas' ? 'active' : ''}`}
            onClick={() => setFilterCat('Todas')}
          >
            Todas ({expenses.length})
          </button>
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={`pill ${filterCat === c ? 'active' : ''}`}
              onClick={() => setFilterCat(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Chronological List */}
      {sortedExpenses.length === 0 ? (
        <div className="empty-state">
          <Wallet size={28} />
          <div style={{ fontWeight: 600, color: 'var(--ink)' }}>Sin gastos registrados</div>
          <div style={{ fontSize: 13 }}>
            Registra compras, fletes o gastos del dia arriba para calcular la utilidad neta real.
          </div>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Categoria</th>
                <th>Metodo</th>
                <th style={{ textAlign: 'right' }}>Monto USD</th>
                <th style={{ textAlign: 'right' }}>Monto Bs</th>
                {canDeleteExpense && <th style={{ width: 64 }} />}
              </tr>
            </thead>
            <tbody>
              {sortedExpenses.map((e) => {
                const dateText = (() => {
                  try {
                    return new Date(e.createdAt).toLocaleString('es-VE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    });
                  } catch {
                    return '-';
                  }
                })();
                return (
                  <tr key={e.id}>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                      {dateText}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{e.concept}</div>
                      {e.notes && (
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{e.notes}</div>
                      )}
                    </td>
                    <td>
                      <span className="badge">{e.category}</span>
                    </td>
                    <td style={{ fontSize: 12.5 }}>{METHOD_LABELS[e.method] || e.method}</td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>
                      {formatUsd(Number(e.amountUsd || 0))}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', color: 'var(--ink-secondary)' }}>
                      {formatBs(Number(e.amountBs || Number(e.amountUsd || 0) * activeRate))}
                    </td>
                    {canDeleteExpense && (
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30, color: 'var(--danger)' }}
                          onClick={() => handleDelete(e)}
                          title="Eliminar gasto"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
