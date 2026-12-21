import { useDeferredValue, useMemo, useState } from 'react';
import { Receipt, Search, X, AlertTriangle, Check } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd, formatCaracasDateTime } from '../lib/rates.js';
import { matchesSearchQuery } from '../lib/search.js';
import { can, ACTIONS } from '../lib/permissions.js';
import ReturnSaleModal from '../components/ReturnSaleModal.jsx';
import ReceiptModal from '../components/ReceiptModal.jsx';

const STATUS_FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'pagada', label: 'Pagadas' },
  { id: 'fiado_pendiente', label: 'Fiado pendiente' },
  { id: 'anulada', label: 'Anuladas' },
];

const METHOD_OPTIONS = [
  { id: 'all', label: 'Todos los metodos' },
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'pago_movil', label: 'Pago Movil' },
  { id: 'efectivo_bs', label: 'Efectivo Bs' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'punto', label: 'Punto de Venta' },
  { id: 'mixto', label: 'Pago Mixto' },
  { id: 'fiado', label: 'Fiado' },
];

const METHOD_LABELS = Object.fromEntries(METHOD_OPTIONS.map((m) => [m.id, m.label]));

function statusBadge(sale) {
  if (sale.status === 'anulada') {
    return <span className="badge badge-danger">Anulada</span>;
  }
  if (sale.status === 'fiado_pendiente') {
    return <span className="badge badge-warning">Fiado pendiente</span>;
  }
  if (sale.status === 'fiado_pagado') {
    return <span className="badge badge-success">Fiado pagado</span>;
  }
  return <span className="badge badge-success">Pagada</span>;
}

export default function SalesHistoryView() {
  const { sales = [], activeRate = 0, cancelSale, role, isDemo } = useStore();
  const canVoidSale = can(role, ACTIONS.SALE_VOID, { isDemo });

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');

  const [receiptSale, setReceiptSale] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);
  const [cancelError, setCancelError] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelConfirmText, setCancelConfirmText] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const cancelTargetFolio = String(cancelTarget?.folio || cancelTarget?.id || '')
    .trim()
    .toUpperCase();
  const cleanCancelConfirm = String(cancelConfirmText || '').trim().toUpperCase();
  const isCancelConfirmed =
    Boolean(cancelTarget) &&
    (cleanCancelConfirm === 'ANULAR' ||
      (cancelTargetFolio && cleanCancelConfirm === cancelTargetFolio));

  const filteredSales = useMemo(() => {
    const hasQuery = Boolean(String(deferredQuery || '').trim());
    return [...sales]
      .filter((s) => {
        if (!s) return false;
        if (statusFilter === 'pagada') {
          if (s.status !== 'pagada' && s.status !== 'fiado_pagado') return false;
        } else if (statusFilter !== 'all' && s.status !== statusFilter) {
          return false;
        }
        if (methodFilter !== 'all' && s.paymentMethod !== methodFilter) return false;
        if (!hasQuery) return true;

        const itemsNames = (Array.isArray(s.items) ? s.items : [])
          .map((it) => it.productName || it.name)
          .join(' ');
        const splitAccountLabels = (Array.isArray(s.paymentSplits) ? s.paymentSplits : [])
          .map((sp) => sp?.accountLabel)
          .filter(Boolean)
          .join(' ');
        return matchesSearchQuery(
          [
            s.folio,
            s.id,
            s.customerName,
            s.customerPhone,
            s.paymentRef,
            s.pagoMovilAccountLabel,
            splitAccountLabels,
            s.notes,
            itemsNames,
          ],
          deferredQuery,
        );
      })
      .sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      );
  }, [sales, deferredQuery, statusFilter, methodFilter]);

  const closeCancelModal = () => {
    setCancelTarget(null);
    setCancelReason('');
    setCancelConfirmText('');
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget || !canVoidSale || !isCancelConfirmed) return;
    setCancelling(true);
    try {
      const result = await cancelSale(cancelTarget.id, cancelReason.trim());
      if (!result) throw new Error('La venta ya fue anulada.');
      setStatusMsg(
        `Venta ${cancelTarget.folio || cancelTarget.id} anulada y stock restaurado.`,
      );
      closeCancelModal();
    } catch (err) {
      setCancelError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Historial de Ventas</h1>
          <p className="page-subtitle">
            {filteredSales.length} operaciones mostradas de {sales.length} totales
          </p>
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

      {/* Search & Filters */}
      <div className="stack-sm">
        <div className="row-gap">
          <div className="search-box">
            <Search size={16} className="search-box-icon" />
            <input
              type="text"
              className="input"
              placeholder="Buscar por folio (V-0001), cliente, referencia o producto..."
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

          <select
            className="select"
            style={{ width: 'auto', minWidth: 190 }}
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            {METHOD_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="pills-row">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`pill accent ${statusFilter === st.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(st.id)}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {filteredSales.length === 0 ? (
        <div className="empty-state">
          <Receipt size={28} />
          <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
            No hay ventas para mostrar
          </div>
          <div style={{ fontSize: 13 }}>
            Las ventas cobradas desde Caja POS aparecen en este listado.
          </div>
        </div>
      ) : (
        <div className="table-wrap sales-history">
          <table className="data-table">
            <thead>
              <tr>
                <th>Folio / Fecha</th>
                <th>Cliente</th>
                <th>Productos</th>
                <th>Metodo</th>
                <th>Estado</th>
                <th style={{ textAlign: 'right' }}>Total</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredSales.map((s) => {
                const items = Array.isArray(s.items) ? s.items : [];
                const totalUnits = items.reduce(
                  (acc, it) => acc + Number(it.unitsDeducted || it.qty || 0),
                  0,
                );
                const dateText = formatCaracasDateTime(s.createdAt);
                const isVoided = s.status === 'anulada';
                const totalBs = Number(
                  s.totalBs || Number(s.totalUsd || 0) * Number(s.rateApplied || activeRate || 0),
                );
                const pmSplitLabel = Array.isArray(s.paymentSplits)
                  ? s.paymentSplits.find((sp) => sp?.method === 'pago_movil' && sp?.accountLabel)
                      ?.accountLabel || ''
                  : '';
                const pmAccountLabel = String(s.pagoMovilAccountLabel || pmSplitLabel || '').trim();

                return (
                  <tr key={s.id} style={{ opacity: isVoided ? 0.65 : 1 }}>
                    <td>
                      <div className="mono" style={{ fontWeight: 700 }}>
                        {s.folio || s.id}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {dateText}
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 600 }}>{s.customerName || 'Cliente de contado'}</div>
                      {s.customerPhone && (
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                          {s.customerPhone}
                        </div>
                      )}
                    </td>

                    <td>
                      <div style={{ fontSize: 12.5 }}>
                        {items.length} linea{items.length === 1 ? '' : 's'} ({totalUnits} uds)
                      </div>
                      {items[0] && (
                        <div className="truncate" style={{ fontSize: 11.5, color: 'var(--ink-muted)', maxWidth: 220 }}>
                          {items.map((it) => `${it.qty}x ${it.productName || it.name}`).join(', ')}
                        </div>
                      )}
                    </td>

                    <td>
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                        {METHOD_LABELS[s.paymentMethod] || s.paymentMethod}
                        {pmAccountLabel && (
                          <span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>
                            {s.paymentMethod === 'pago_movil'
                              ? ` · ${pmAccountLabel}`
                              : ` · PM ${pmAccountLabel}`}
                          </span>
                        )}
                      </div>
                      {s.paymentRef && (
                        <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          Ref: {s.paymentRef}
                        </div>
                      )}
                    </td>

                    <td>
                      {statusBadge(s)}
                      {s.returns?.length > 0 && (
                        <details className="sale-returns">
                          <summary className="badge badge-warning">
                            {s.cancelledByReturn ? 'Dev. total' : 'Dev. parcial'} ({s.returns.length})
                          </summary>
                          {s.returns.map((entry) => (
                            <div key={entry.id}>
                              {entry.qty} x {entry.name} · {formatUsd(entry.amountUsd)}
                              <div>{entry.reason} · {formatCaracasDateTime(entry.createdAt)}</div>
                              {entry.refundUsd > 0 && (
                                <div>Reintegro por {METHOD_LABELS[entry.refundMethod]} {entry.accountLabel} · {formatUsd(entry.refundUsd)}</div>
                              )}
                            </div>
                          ))}
                        </details>
                      )}
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontWeight: 800 }}>
                        {formatUsd(Number(s.totalUsd || 0))}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {formatBs(totalBs)}
                      </div>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div className="row-gap" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => setReceiptSale(s)}
                        >
                          <Receipt size={13} />
                          <span>Recibo</span>
                        </button>

                        {!isVoided && canVoidSale && items.length > 0 && (
                          <button type="button" className="btn btn-outline btn-xs" onClick={() => setReturnTarget(s)}>
                            Devolver item
                          </button>
                        )}
                        {!isVoided && canVoidSale && (
                          <button
                            type="button"
                            className="btn btn-soft-danger btn-xs"
                            onClick={() => {
                              setCancelError('');
                              setCancelTarget(s);
                              setCancelReason('');
                              setCancelConfirmText('');
                            }}
                          >
                            Anular
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Receipt Modal */}
      {receiptSale && <ReceiptModal sale={receiptSale} onClose={() => setReceiptSale(null)} />}

      {returnTarget && canVoidSale && (
        <ReturnSaleModal sale={returnTarget} onClose={() => setReturnTarget(null)}
          onSaved={(result) => {
            setStatusMsg('Devolución registrada en ' + result.folio + '. Inventario actualizado.');
            setReturnTarget(null);
          }}
        />
      )}

      {/* Cancel Sale Modal */}
      {cancelTarget && canVoidSale && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCancelModal();
          }}
        >
          <div className="modal-panel" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 className="modal-title">
                <AlertTriangle size={18} color="var(--danger)" />
                <span>Anular Venta {cancelTarget.folio || cancelTarget.id}</span>
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={closeCancelModal}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel} className="modal-body stack-md">
              <div className="alert alert-warning">
                <div className="alert-content">
                  <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Al anular esta venta por{' '}
                    <strong className="mono">{formatUsd(Number(cancelTarget.totalUsd || 0))}</strong>,
                    las unidades descontadas regresaran automaticamente al inventario.
                  </span>
                </div>
              </div>

              <div>
                <label className="field-label">Motivo de anulacion (opcional)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ej. Error de digitacion o devolucion"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>

              <div>
                <label className="field-label">
                  Escribe <strong className="mono">ANULAR</strong> o{' '}
                  <strong className="mono">{cancelTarget.folio || cancelTarget.id}</strong> para habilitar
                </label>
                <input
                  type="text"
                  className="input mono"
                  placeholder={`ANULAR o ${cancelTarget.folio || cancelTarget.id}`}
                  value={cancelConfirmText}
                  onChange={(e) => setCancelConfirmText(e.target.value)}
                  autoComplete="off"
                />
              </div>

              {cancelError && <div className="alert alert-danger" role="alert">{cancelError}</div>}
              <div className="modal-footer" style={{ margin: '0 -18px -16px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={closeCancelModal}
                >
                  Volver
                </button>
                <button
                  type="submit"
                  className="btn btn-danger"
                  disabled={cancelling || !isCancelConfirmed}
                >
                  <span>{cancelling ? 'Anulando...' : 'Confirmar anulacion'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
