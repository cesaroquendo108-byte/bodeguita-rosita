import { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { quotePartialReturn, useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd } from '../lib/rates.js';

const METHODS = [
  ['efectivo_usd', 'Efectivo USD'],
  ['efectivo_bs', 'Efectivo Bs'],
  ['pago_movil', 'Pago Móvil'],
  ['zelle', 'Zelle'],
  ['punto', 'Punto de venta'],
];

export default function ReturnSaleModal({ sale, onClose, onSaved }) {
  const { settings, returnSaleItem } = useStore();
  const accounts = settings.pagoMovilAccounts.filter((a) => a.active);
  const methods = METHODS.filter(([id]) => id !== 'pago_movil' || accounts.length);
  const [itemIndex, setItemIndex] = useState(0);
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState(
    methods.find(([id]) => id === sale.paymentMethod)?.[0] || 'efectivo_usd',
  );
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.id === sale.pagoMovilAccountId)?.id || accounts[0]?.id || '',
  );
  const [error, setError] = useState('');
  const returnQty = Number(qty);
  let quote;
  let validationError;
  try {
    quote = quotePartialReturn(sale, itemIndex, returnQty);
  } catch (err) {
    validationError = err.message;
  }
  const hasRefund = quote && (quote.refundUsd > 0 || quote.refundBs > 0);

  const confirm = (event) => {
    event.preventDefault();
    if (!quote || !reason.trim()) return;
    try {
      const result = returnSaleItem(sale.id, {
        itemIndex, returnQty, reason: reason.trim(), expectedUpdatedAt: sale.updatedAt,
        refundMethod: method, accountId, accountLabel: accounts.find((a) => a.id === accountId)?.label,
      });
      onSaved(result);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="return-title">
        <div className="modal-header">
          <h3 className="modal-title" id="return-title"><RotateCcw size={17} /> Devolver item · {sale.folio}</h3>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Cerrar"><X size={16} /></button>
        </div>
        <form className="modal-body stack-md" onSubmit={confirm}>
          <label>
            <span className="field-label">Producto vendido</span>
            <select className="select" value={itemIndex}
              onChange={(e) => { setItemIndex(Number(e.target.value)); setQty('1'); }}>
              {sale.items.map((item, index) => (
                <option key={index} value={index}>{item.qty} x {item.name || item.productName} ({item.mode})</option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label">Cantidad a devolver (máximo {sale.items[itemIndex].qty})</span>
            <input className="input mono" type="number" inputMode="numeric" min={1}
              max={sale.items[itemIndex].qty} step={1} required value={qty} onChange={(e) => setQty(e.target.value)} />
          </label>
          <label>
            <span className="field-label">Motivo de la devolución</span>
            <input className="input" required value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Producto dañado" />
          </label>
          {quote && (
            <div className="card card-pad stack-sm">
              <div className="row-between">
                <span>Monto a descontar</span>
                <strong className="mono">{formatUsd(quote.amountUsd)} / {formatBs(quote.amountBs)}</strong>
              </div>
              <div className="row-between">
                <span>Nuevo total</span><strong className="mono">{formatUsd(quote.next.totalUsd)}</strong>
              </div>
              {sale.paymentMethod === 'fiado' && (
                <div className="row-between">
                  <span>Saldo pendiente</span><strong className="mono">{formatUsd(quote.next.balanceDueUsd)}</strong>
                </div>
              )}
              {quote.next.status === 'anulada' && (
                <span className="alert alert-warning">La devolución cubre toda la nota. La venta quedará anulada.</span>
              )}
            </div>
          )}
          {hasRefund && (
            <label>
              <span className="field-label">Cómo reintegras {formatUsd(quote.refundUsd)} / {formatBs(quote.refundBs)}</span>
              <select className="select" value={method} onChange={(e) => setMethod(e.target.value)}>
                {methods.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          )}
          {hasRefund && method === 'pago_movil' && (
            <label>
              <span className="field-label">Cuenta del reintegro</span>
              <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </label>
          )}
          {(error || validationError) && <div className="alert alert-danger" role="alert">{error || validationError}</div>}
          <div className="row-gap">
            <button className="btn btn-outline" type="button" onClick={onClose}>Volver</button>
            <button className="btn btn-primary" type="submit" disabled={!quote || !reason.trim()}>
              Confirmar devolución
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
