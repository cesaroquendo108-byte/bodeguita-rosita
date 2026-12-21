import { useState } from 'react';
import { Check, Copy, Image, Receipt, Share2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { copyCustomerText, whatsAppLink } from '../lib/customerContact.js';
import { formatCaracasDateTime, formatUsd, round2 } from '../lib/rates.js';
import { renderAbonoReceiptPngBlob, shareOrDownloadPng } from '../lib/receiptCanvas.js';

export const ABONO_METHODS = [
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'pago_movil', label: 'Pago Movil' },
  { id: 'efectivo_bs', label: 'Efectivo Bs' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'punto', label: 'Punto de Venta' },
];

// Las notas antiguas solo guardaban el saldo actual. Al reimprimir, se revierten
// los abonos y las devoluciones posteriores en una copia para el comprobante.
function paymentAtDate(sale, payments, index) {
  const payment = payments[index];
  if (payment.balanceAfterUsd != null || !payment.createdAt || sale.paidUsd == null) return payment;
  let total = Number(sale.totalUsd);
  let paid = Number(sale.paidUsd);
  for (const entry of sale.returns || []) {
    if (entry.createdAt > payment.createdAt) {
      total += Number(entry.amountUsd || 0);
      paid += Number(entry.refundUsd || 0);
    }
  }
  for (const later of payments.slice(0, index)) paid -= Number(later.amountUsd || 0);
  return {
    ...payment,
    totalAtPaymentUsd: round2(total),
    totalPaidAfterUsd: round2(paid),
    balanceAfterUsd: round2(Math.max(0, total - paid)),
  };
}

export function AbonoHistory({ sale, onView, showFolio = false }) {
  if (!Array.isArray(sale.payments) || !sale.payments.length) return null;
  const payments = [...sale.payments].sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  );
  return (
    <details style={{ fontSize: 12.5 }}>
      <summary style={{ cursor: 'pointer', paddingBlock: 6, fontWeight: 600 }}>
        {showFolio && `${sale.folio || sale.id} · `}Abonos registrados ({payments.length})
      </summary>
      {payments.map((payment, index) => {
        const method = ABONO_METHODS.find((m) => m.id === payment.method);
        return (
          <div className="row-between" key={payment.id || index} style={{ paddingBlock: 6 }}>
            <div>
              <strong className="mono">{formatUsd(payment.amountUsd)}</strong>
              {' · '}{method?.label || payment.method} {payment.accountLabel}
              <div style={{ color: 'var(--ink-secondary)' }}>
                {formatCaracasDateTime(payment.createdAt)}
                {payment.ref && ` · Ref. ${payment.ref}`}
              </div>
            </div>
            <button type="button" className="btn btn-outline btn-sm"
              onClick={() => onView([{ sale, payment: paymentAtDate(sale, payments, index) }])}>
              <Receipt size={14} /> Comprobante
            </button>
          </div>
        );
      })}
    </details>
  );
}

export default function AbonoReceipt({ receipts, onClose }) {
  const { activeRate, settings, customers, buildAbonoReceiptText } = useStore();
  const [index, setIndex] = useState(0);
  const [copiedId, setCopiedId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const { sale, payment } = receipts[index];
  const phone = customers.find((customer) => customer.id === sale.customerId)?.phone ?? sale.customerPhone;
  const text = buildAbonoReceiptText(sale, payment);
  const folio = sale.folio || sale.id;

  const handleCopy = async () => {
    setError('');
    try {
      await copyCustomerText(text);
      setCopiedId(index);
    } catch {
      setError('No se pudo copiar. Selecciona el texto del comprobante para copiarlo.');
    }
  };

  const handlePng = async () => {
    setCreating(true);
    setError('');
    try {
      const png = await renderAbonoReceiptPngBlob(sale, payment, settings, activeRate);
      const name = `abono-${folio}-${payment.id || index}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      await shareOrDownloadPng(png, `${name}.png`, `Comprobante de abono ${folio}`, text);
    } catch (err) {
      setError(err?.message || 'No se pudo generar la imagen PNG.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="abono-receipt-title"
        style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <h3 id="abono-receipt-title" className="modal-title">
            <Receipt size={18} color="var(--accent)" /> Comprobante de abono
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar comprobante">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body stack-md">
          {receipts.length > 1 && (
            <label>
              <span className="field-label">Comprobantes por nota ({receipts.length})</span>
              <select className="select" disabled={creating} value={index}
                onChange={(e) => {
                  setIndex(Number(e.target.value));
                  setCopiedId(null);
                  setError('');
                }}>
                {receipts.map((entry, i) => (
                  <option value={i} key={entry.sale.id}>
                    {entry.sale.folio || entry.sale.id} · {formatUsd(entry.payment.amountUsd)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="receipt-paper receipt-printable"
            style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', userSelect: 'text' }}>
            {text}
          </div>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-outline btn-sm" onClick={handleCopy}>
            {copiedId === index ? <><Check size={14} /> Copiado</> : <><Copy size={14} /> Copiar texto</>}
          </button>
          <a className="btn btn-success btn-sm" href={whatsAppLink(phone, text)}
            target="_blank" rel="noopener noreferrer">
            <Share2 size={14} /> WhatsApp
          </a>
          <button type="button" className="btn btn-outline btn-sm" onClick={handlePng} disabled={creating}>
            <Image size={14} /> {creating ? 'Generando...' : 'Imagen PNG'}
          </button>
        </div>
      </div>
    </div>
  );
}
