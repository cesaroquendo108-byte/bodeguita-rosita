import { useMemo, useState } from 'react';
import { X, Copy, Check, Share2, Printer, Receipt } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd } from '../lib/rates.js';

const PAYMENT_LABELS = {
  efectivo_usd: 'Efectivo USD',
  pago_movil: 'Pago Movil',
  efectivo_bs: 'Efectivo Bs',
  zelle: 'Zelle',
  punto: 'Punto de Venta',
  mixto: 'Pago Mixto',
  fiado: 'Fiado / Credito',
};

function sanitizePhoneForWa(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) {
    return `58${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('4')) {
    return `58${digits}`;
  }
  return digits;
}

export default function ReceiptModal({ sale, onClose }) {
  const { settings, customers, buildReceiptText } = useStore();
  const [copied, setCopied] = useState(false);

  const customerObj = useMemo(() => {
    if (!sale || !Array.isArray(customers)) return null;
    if (!sale.customerId) return null;
    return customers.find((c) => c.id === sale.customerId) || null;
  }, [sale, customers]);

  const receiptText = useMemo(() => {
    if (!sale) return '';
    if (typeof buildReceiptText === 'function') {
      const built = buildReceiptText(sale);
      if (built) return built;
    }
    const totalUsd = Number(sale.totalUsd || 0);
    const rate = Number(sale.rateApplied || sale.rate || sale.rateUsed || 0);
    const totalBs = Number(sale.totalBs || totalUsd * rate);
    const lines = [
      settings?.businessName || 'Bodeguita Rosita',
      `Recibo: ${sale.folio || sale.id}`,
      `Fecha: ${new Date(sale.createdAt || sale.created || Date.now()).toLocaleString('es-VE')}`,
      `Total: ${formatUsd(totalUsd)} (${formatBs(totalBs)})`,
    ];
    return lines.join('\n');
  }, [sale, buildReceiptText, settings]);

  if (!sale) return null;

  const businessName = settings?.businessName || settings?.nombreNegocio || 'Bodeguita Rosita';
  const businessRif = settings?.rif || '';
  const businessPhone = settings?.phone || settings?.telefono || '';
  const receiptFooter =
    settings?.whatsappFooter ||
    settings?.receiptFooter ||
    settings?.pieRecibo ||
    'Gracias por su compra. Conserve este comprobante.';

  const items = Array.isArray(sale.items) ? sale.items : [];
  const totalUsd = Number(sale.totalUsd || 0);
  const discountUsd = Number(sale.discountUsd || 0);
  const subtotalUsd = Number(sale.subtotalUsd ?? totalUsd + discountUsd);
  const rateUsed = Number(sale.rateApplied || sale.rate || sale.rateUsed || sale.tasa || 0);
  const totalBs = Number(sale.totalBs || (rateUsed > 0 ? totalUsd * rateUsed : 0));
  const paidUsd = Number(sale.paidUsd ?? (sale.paymentMethod === 'fiado' ? 0 : totalUsd));
  const balanceUsd = Math.max(0, Number(sale.balanceDueUsd ?? sale.balanceUsd ?? (totalUsd - paidUsd)));
  const changeUsd = Number(sale.changeUsd || 0);
  const changeBs = Number(sale.changeBs || (rateUsed > 0 ? changeUsd * rateUsed : 0));
  const isVoided = sale.status === 'anulada' || sale.status === 'cancelled' || sale.cancelled === true;
  const paymentRef = sale.paymentRef || sale.reference || '';
  const saleNotes = sale.notes || sale.note || '';
  const validSplits = Array.isArray(sale.paymentSplits)
    ? sale.paymentSplits.filter((sp) => Number(sp?.amountUsd || 0) > 0 || Number(sp?.amountBs || 0) > 0)
    : [];
  const pmSplitLabel =
    validSplits.find((sp) => sp.method === 'pago_movil' && sp.accountLabel)?.accountLabel || '';
  const pmAccountLabel = String(sale.pagoMovilAccountLabel || pmSplitLabel || '').trim();

  const dateText = (() => {
    try {
      const d = new Date(sale.createdAt || sale.created || sale.date || Date.now());
      return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('es-VE');
    } catch {
      return '-';
    }
  })();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = receiptText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleWhatsApp = () => {
    const rawPhone = sale.customerPhone || customerObj?.phone || '';
    const waPhone = sanitizePhoneForWa(rawPhone);
    const encoded = encodeURIComponent(receiptText);
    const url = waPhone ? `https://wa.me/${waPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <h3 className="modal-title">
            <Receipt size={18} color="var(--accent)" />
            <span>Nota de Entrega</span>
          </h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Cerrar recibo"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="receipt-paper receipt-printable">
            <div style={{ textAlign: 'center', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 15, textTransform: 'uppercase' }}>
                {businessName}
              </div>
              {businessRif && <div style={{ fontSize: 11.5 }}>RIF: {businessRif}</div>}
              {businessPhone && <div style={{ fontSize: 11.5 }}>Tel: {businessPhone}</div>}
            </div>

            <div className="receipt-divider" />

            <div className="receipt-row">
              <span>Folio:</span>
              <strong>{sale.folio || sale.code || sale.id}</strong>
            </div>
            <div className="receipt-row">
              <span>Fecha:</span>
              <span>{dateText}</span>
            </div>
            <div className="receipt-row">
              <span>Cliente:</span>
              <span>{sale.customerName || customerObj?.name || 'Cliente de contado'}</span>
            </div>
            <div className="receipt-row">
              <span>Estado:</span>
              <span>
                {isVoided
                  ? 'ANULADA'
                  : sale.paymentMethod === 'fiado' && balanceUsd > 0
                    ? 'FIADO PENDIENTE'
                    : 'PAGADA'}
              </span>
            </div>

            <div className="receipt-divider" />

            <div className="stack-sm" style={{ gap: 6 }}>
              {items.map((item, idx) => {
                const qty = Number(item.qty ?? item.quantity ?? 1);
                const mode = item.mode === 'caja' ? 'caja' : 'unidad';
                const unitPrice = Number(item.unitPriceUsd ?? item.priceUsd ?? 0);
                const lineTotal = Number(item.lineTotalUsd ?? item.subtotalUsd ?? item.totalUsd ?? qty * unitPrice);
                const unitsTotal = Number(
                  item.unitsDeducted ??
                    item.unitsDelta ??
                    (mode === 'caja' ? qty * Number(item.unidadesPorCaja || item.factorUnidades || 1) : qty),
                );
                return (
                  <div key={`${item.productId || idx}-${mode}`} style={{ fontSize: 12 }}>
                    <div className="receipt-row" style={{ fontWeight: 700 }}>
                      <span>{item.productName || item.name || 'Producto'}</span>
                      <span>{formatUsd(lineTotal)}</span>
                    </div>
                    <div style={{ color: '#52525B', fontSize: 11 }}>
                      {qty} {mode === 'caja' ? (qty === 1 ? 'caja' : 'cajas') : qty === 1 ? 'ud' : 'uds'} x{' '}
                      {formatUsd(unitPrice)}
                      {mode === 'caja' ? ` (${unitsTotal} uds)` : ''}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="receipt-divider" />

            <div className="receipt-row">
              <span>Subtotal:</span>
              <span>{formatUsd(subtotalUsd)}</span>
            </div>
            {discountUsd > 0 && (
              <div className="receipt-row">
                <span>Descuento:</span>
                <span>-{formatUsd(discountUsd)}</span>
              </div>
            )}
            <div className="receipt-row" style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
              <span>TOTAL USD:</span>
              <span>{formatUsd(totalUsd)}</span>
            </div>
            {rateUsed > 0 && (
              <>
                <div className="receipt-row" style={{ fontSize: 12 }}>
                  <span>
                    Tasa ({String(sale.rateMode || 'bcv').toUpperCase()}):
                  </span>
                  <span>{formatBs(rateUsed)}</span>
                </div>
                <div className="receipt-row" style={{ fontWeight: 700 }}>
                  <span>TOTAL BS:</span>
                  <span>{formatBs(totalBs)}</span>
                </div>
              </>
            )}

            <div className="receipt-divider" />

            <div className="receipt-row">
              <span>Metodo:</span>
              <span>
                {PAYMENT_LABELS[sale.paymentMethod] || sale.paymentMethod || 'Efectivo'}
                {sale.paymentMethod === 'pago_movil' && pmAccountLabel ? ` (${pmAccountLabel})` : ''}
              </span>
            </div>
            {sale.paymentMethod !== 'pago_movil' && pmAccountLabel && (
              <div className="receipt-row">
                <span>Cuenta Pago Movil:</span>
                <span>{pmAccountLabel}</span>
              </div>
            )}
            {sale.paymentMethod === 'mixto' && validSplits.length > 0 && (
              <div style={{ marginTop: 4, fontSize: 11, color: '#3F3F46', display: 'flex', flexDirection: 'column', gap: 2 }}>
                {validSplits.map((sp, idx) => (
                  <div key={`${sp.method}-${idx}`} className="receipt-row">
                    <span>
                      {PAYMENT_LABELS[sp.method] || sp.method}
                      {sp.accountLabel ? ` (${sp.accountLabel})` : ''}
                      {sp.ref ? ` Ref ${sp.ref}` : ''}:
                    </span>
                    <span className="mono">{formatUsd(Number(sp.amountUsd || 0))}</span>
                  </div>
                ))}
              </div>
            )}
            {paymentRef && (
              <div className="receipt-row">
                <span>Referencia:</span>
                <span>{paymentRef}</span>
              </div>
            )}
            {Number(sale.receivedUsd || 0) > 0 && (
              <div className="receipt-row">
                <span>Recibido:</span>
                <span>{formatUsd(Number(sale.receivedUsd))}</span>
              </div>
            )}
            {changeUsd > 0 && (
              <div className="receipt-row" style={{ fontWeight: 700 }}>
                <span>Vuelto:</span>
                <span>
                  {formatUsd(changeUsd)} ({formatBs(changeBs)})
                </span>
              </div>
            )}
            {(sale.paymentMethod === 'fiado' || balanceUsd > 0) && (
              <div className="receipt-row" style={{ fontWeight: 700, color: '#DC2626' }}>
                <span>Saldo pendiente:</span>
                <span>{formatUsd(balanceUsd)}</span>
              </div>
            )}
            {saleNotes && (
              <div style={{ marginTop: 6, fontSize: 11.5, color: '#52525B' }}>
                Nota: {saleNotes}
              </div>
            )}

            {Array.isArray(settings?.pagoMovilAccounts) &&
              settings.pagoMovilAccounts.some((a) => a && a.active !== false) &&
              (sale.paymentMethod === 'pago_movil' ||
                sale.paymentMethod === 'mixto' ||
                sale.paymentMethod === 'fiado' ||
                balanceUsd > 0) && (
                <div style={{ marginTop: 8, fontSize: 11, color: '#3F3F46', lineHeight: 1.45 }}>
                  <div style={{ fontWeight: 700 }}>Datos Pago Movil:</div>
                  {settings.pagoMovilAccounts
                    .filter((a) => a && a.active !== false)
                    .map((acc) => (
                      <div key={acc.id}>
                        {acc.label}: {[acc.bank, acc.phone, acc.cedula ? `CI ${acc.cedula}` : ''].filter(Boolean).join(' · ')}
                      </div>
                    ))}
                </div>
              )}

            <div className="receipt-divider" />

            <div style={{ textAlign: 'center', fontSize: 11.5, color: '#52525B' }}>
              {receiptFooter}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-outline btn-sm" onClick={handleCopy}>
            {copied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
            <span>{copied ? 'Copiado' : 'Copiar texto'}</span>
          </button>

          <button type="button" className="btn btn-success btn-sm" onClick={handleWhatsApp}>
            <Share2 size={14} />
            <span>WhatsApp</span>
          </button>

          <button type="button" className="btn btn-dark btn-sm" onClick={() => window.print()}>
            <Printer size={14} />
            <span>Imprimir</span>
          </button>
        </div>
      </div>
    </div>
  );
}
