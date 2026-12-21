import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  X,
  Phone,
  DollarSign,
  Share2,
  Copy,
  Check,
  AlertTriangle,
  Clock,
  Camera,
} from 'lucide-react';
import pb from '../lib/pocketbase.js';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd, round2, parseVeNumber, formatCaracasDateTime } from '../lib/rates.js';
import AbonoReceipt, { ABONO_METHODS, AbonoHistory } from '../components/AbonoReceipt.jsx';
import CustomerDirectory from '../components/CustomerDirectory.jsx';
import { copyCustomerText, whatsAppLink } from '../lib/customerContact.js';
import { matchesSearchQuery } from '../lib/search.js';
import { computeFileSha256, verifyPaymentProofClient } from '../lib/paymentProof.js';

function numVe(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseVeNumber(value, 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function buildOcrPillResult({ ocrRes, dupCheck, expectedBs, detectedRef }) {
  if (dupCheck?.duplicateSha || dupCheck?.duplicateRef) {
    const folioTag = dupCheck.matchedFolio ? ` (${dupCheck.matchedFolio})` : '';
    return {
      tone: 'danger',
      pillText: dupCheck.duplicateSha ? `Imagen ya usada${folioTag}` : `Ref duplicada${folioTag}`,
      detailText: 'Este comprobante o referencia ya aparece en otra operacion.',
    };
  }
  if (ocrRes?.status === 'verified') {
    const parts = [
      'Verificado',
      detectedRef ? `Ref ${detectedRef}` : '',
      ocrRes.amountBs ? formatBs(ocrRes.amountBs) : '',
    ].filter(Boolean);
    return {
      tone: 'verified',
      pillText: parts.join(' · '),
      detailText: ocrRes.bank ? `Banco: ${ocrRes.bank}` : '',
    };
  }
  if (ocrRes?.status === 'amount_mismatch') {
    return {
      tone: 'warning',
      pillText: ocrRes.amountBs ? `Monto distinto: ${formatBs(ocrRes.amountBs)}` : 'Monto no coincide',
      detailText: expectedBs > 0 ? `Esperado aprox.: ${formatBs(expectedBs)}` : '',
    };
  }
  const reason =
    Array.isArray(ocrRes?.suspicionReasons) && ocrRes.suspicionReasons.length > 0
      ? ocrRes.suspicionReasons[0]
      : ocrRes?.error || '';
  return {
    tone: 'neutral',
    pillText: ocrRes?.ok === false ? 'OCR no disponible - manual' : 'Revisar manualmente',
    detailText: reason,
  };
}

export default function DebtsView() {
  const { openDebtsByCustomer, activeRate } = useStore();
  const [directory, setDirectory] = useState(false);
  const [receipts, setReceipts] = useState([]);

  const totals = useMemo(() => {
    const totalUsd = round2(
      openDebtsByCustomer.reduce((acc, g) => acc + Number(g.totalDueUsd || 0), 0),
    );
    const totalBs = round2(totalUsd * Number(activeRate || 0));
    return { totalUsd, totalBs };
  }, [openDebtsByCustomer, activeRate]);

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Cuentas por Cobrar (Fiados)</h1>
          <p className="page-subtitle">
            {openDebtsByCustomer.length} {openDebtsByCustomer.length === 1 ? 'cliente' : 'clientes'} con saldo pendiente · Tasa{' '}
            <span className="mono">{formatBs(Number(activeRate || 0))}</span>
          </p>
        </div>

        <div className="card card-pad" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>
            Total por cobrar hoy
          </div>
          <div className="row-gap">
            <span className="mono" style={{ fontSize: 19, fontWeight: 800, color: 'var(--danger)' }}>
              {formatUsd(totals.totalUsd)}
            </span>
            <span className="mono" style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              ({formatBs(totals.totalBs)})
            </span>
          </div>
        </div>
      </div>

      <div>
        <div className="segmented-switch" role="group" aria-label="Cuentas y clientes">
          <button type="button" className={`segmented-btn${directory ? '' : ' active'}`}
            aria-pressed={!directory} onClick={() => setDirectory(false)}>
            Fiados pendientes
          </button>
          <button type="button" className={`segmented-btn${directory ? ' active' : ''}`}
            aria-pressed={directory} onClick={() => setDirectory(true)}>
            Clientes
          </button>
        </div>
      </div>
      {directory
        ? <CustomerDirectory onViewReceipt={setReceipts} />
        : <PendingDebts onViewReceipt={setReceipts} />}
      {receipts.length > 0 && (
        <AbonoReceipt receipts={receipts} onClose={() => setReceipts([])} />
      )}
    </div>
  );
}

function PendingDebts({ onViewReceipt }) {
  const {
    openDebtsByCustomer = [],
    activeRate = 0,
    settings = {},
    registerDebtPayment,
    buildDebtReminderText,
    findDuplicateProof,
  } = useStore();

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [copiedKey, setCopiedKey] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [warning, setWarning] = useState('');

  // Modal de abono
  const [activeGroup, setActiveGroup] = useState(null);
  const [targetSaleId, setTargetSaleId] = useState('all');
  const [abonoAmount, setAbonoAmount] = useState('');
  const [abonoCurrency, setAbonoCurrency] = useState('USD');
  const [abonoMethod, setAbonoMethod] = useState('efectivo_usd');
  const [abonoAccountId, setAbonoAccountId] = useState('');
  const [abonoRef, setAbonoRef] = useState('');
  const [abonoNotes, setAbonoNotes] = useState('');
  const [abonoProofHash, setAbonoProofHash] = useState('');
  const [abonoProofPreview, setAbonoProofPreview] = useState('');
  const [abonoProofLoading, setAbonoProofLoading] = useState(false);
  const [abonoProofPill, setAbonoProofPill] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    return () => {
      if (abonoProofPreview) {
        try {
          URL.revokeObjectURL(abonoProofPreview);
        } catch {
          /* noop */
        }
      }
    };
  }, [abonoProofPreview]);

  const clearAbonoProof = () => {
    setAbonoProofHash('');
    setAbonoProofLoading(false);
    setAbonoProofPill(null);
    setAbonoProofPreview((prev) => {
      if (prev) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          /* noop */
        }
      }
      return '';
    });
  };

  const activePagoMovilAccounts = useMemo(() => {
    const list = Array.isArray(settings?.pagoMovilAccounts) ? settings.pagoMovilAccounts : [];
    return list.filter((a) => a && a.active !== false && (a.label || a.phone || a.cedula || a.bank));
  }, [settings?.pagoMovilAccounts]);

  const selectedAbonoAccount = useMemo(() => {
    if (activePagoMovilAccounts.length === 0) return null;
    return (
      activePagoMovilAccounts.find((a) => a.id === abonoAccountId) ||
      activePagoMovilAccounts[0]
    );
  }, [activePagoMovilAccounts, abonoAccountId]);

  const filteredGroups = useMemo(() => {
    if (!String(deferredQuery || '').trim()) return openDebtsByCustomer;
    return openDebtsByCustomer.filter((grp) => {
      const salesFolios = (grp.sales || []).map((s) => s.folio || s.id).join(' ');
      return matchesSearchQuery(
        [grp.customerName, grp.customerPhone, grp.customerCedula, salesFolios],
        deferredQuery,
      );
    });
  }, [openDebtsByCustomer, deferredQuery]);

  const openPaymentModal = (group, specificSaleId = null) => {
    setActiveGroup(group);
    const salesList = Array.isArray(group.sales) ? group.sales : [];
    const chosenId = specificSaleId || (salesList.length === 1 ? salesList[0].id : 'all');
    setTargetSaleId(chosenId);

    let suggestedUsd = Number(group.totalDueUsd || 0);
    if (chosenId !== 'all') {
      const found = salesList.find((s) => s.id === chosenId);
      if (found) suggestedUsd = Number(found.balanceDueUsd ?? found.balanceUsd ?? 0);
    }

    setAbonoCurrency('USD');
    setAbonoAmount(suggestedUsd > 0 ? String(round2(suggestedUsd)) : '');
    setAbonoMethod('efectivo_usd');
    setAbonoAccountId(activePagoMovilAccounts[0]?.id || '');
    setAbonoRef('');
    setAbonoNotes('');
    clearAbonoProof();
    setModalError('');
  };

  const closePaymentModal = () => {
    clearAbonoProof();
    setActiveGroup(null);
  };

  const handleAbonoProofFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const nextPreview = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : '';
    setAbonoProofPreview((prev) => {
      if (prev) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          /* noop */
        }
      }
      return nextPreview;
    });

    setAbonoProofLoading(true);
    setAbonoProofPill({ tone: 'neutral', pillText: 'Leyendo capture...', detailText: '' });

    const amtNum = numVe(abonoAmount);
    const expectedBs =
      abonoCurrency === 'BS'
        ? round2(amtNum)
        : activeRate > 0 && amtNum > 0
          ? round2(amtNum * activeRate)
          : 0;

    let sha256Hash = '';
    try {
      sha256Hash = await computeFileSha256(file);
    } catch {
      sha256Hash = '';
    }
    setAbonoProofHash(sha256Hash);

    let ocrRes = null;
    try {
      ocrRes = await verifyPaymentProofClient({
        file,
        expectedBs: expectedBs > 0 ? expectedBs : undefined,
        pbToken: pb?.authStore?.token || '',
      });
      if (!sha256Hash && ocrRes?.sha256Hash) {
        sha256Hash = ocrRes.sha256Hash;
        setAbonoProofHash(sha256Hash);
      }
    } catch {
      ocrRes = null;
    }

    const detectedRef = String(
      ocrRes?.referenceNumber ?? ocrRes?.reference ?? ocrRes?.ref ?? '',
    ).trim();
    if (detectedRef && !abonoRef.trim()) {
      setAbonoRef(detectedRef);
    }

    const dupCheck =
      typeof findDuplicateProof === 'function'
        ? findDuplicateProof({
            sha256Hash,
            reference: detectedRef || abonoRef.trim(),
          })
        : null;

    setAbonoProofPill(
      buildOcrPillResult({ ocrRes, dupCheck, expectedBs, detectedRef }),
    );
    setAbonoProofLoading(false);
  };

  const handleConfirmAbono = async (e) => {
    e.preventDefault();
    if (!activeGroup || submitting) return;
    setModalError('');

    const rawAmt = numVe(abonoAmount);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      setModalError('Ingresa un monto mayor a cero.');
      return;
    }

    const usdAmount =
      abonoCurrency === 'BS'
        ? activeRate > 0
          ? round2(rawAmt / activeRate)
          : 0
        : round2(rawAmt);

    if (usdAmount <= 0) {
      setModalError('No se pudo convertir el monto a USD.');
      return;
    }

    const current = openDebtsByCustomer.find((group) => group.customerKey === activeGroup.customerKey);
    const salesList = (current?.sales || [])
      .filter((sale) => targetSaleId === 'all' || sale.id === targetSaleId)
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const dueUsd = round2(salesList.reduce((sum, sale) =>
      sum + Number(sale.balanceDueUsd ?? sale.balanceUsd ?? 0), 0));
    if (usdAmount > dueUsd) {
      setModalError(`El abono supera el saldo pendiente de ${formatUsd(dueUsd)}.`);
      return;
    }

    setStatusMsg('');
    setWarning('');
    setSubmitting(true);
    const receipts = [];
    let remaining = usdAmount;
    let remainingBs = round2(rawAmt);
    try {
      const accountPayload =
        abonoMethod === 'pago_movil' && selectedAbonoAccount
          ? {
              accountId: selectedAbonoAccount.id,
              accountLabel: selectedAbonoAccount.label,
            }
          : {};
      const proofPayload =
        abonoMethod === 'pago_movil' && abonoProofHash
          ? { proofHash: abonoProofHash }
          : {};

      for (const sale of salesList) {
        if (remaining <= 0.009) break;
        const due = Number(sale.balanceDueUsd ?? sale.balanceUsd ?? 0);
        if (due <= 0) continue;
        const amountUsd = round2(Math.min(remaining, due));
        const amountBs = remaining === amountUsd ? remainingBs : round2(amountUsd * activeRate);
        const updated = await registerDebtPayment(sale.id, {
          amountUsd,
          ...(abonoCurrency === 'BS' ? { amountBs } : {}),
          method: abonoMethod,
          ref: abonoRef.trim(),
          notes: abonoNotes.trim() || (targetSaleId === 'all' ? 'Abono consolidado' : ''),
          ...accountPayload,
          ...proofPayload,
        });
        const payment = updated?.payments?.at(-1);
        if (!payment) throw new Error('La nota cambió. Vuelve a consultar el saldo.');
        receipts.push({ sale: updated, payment });
        remaining = round2(remaining - payment.amountUsd);
        if (abonoCurrency === 'BS') remainingBs = round2(remainingBs - payment.amountBs);
      }
      setStatusMsg(`Abono de ${formatUsd(usdAmount - remaining)} registrado para ${activeGroup.customerName}.`);
    } catch (err) {
      if (receipts.length) {
        setWarning(`Solo se aplicaron ${formatUsd(usdAmount - remaining)}. Revisa las notas pendientes.`);
      } else {
        setModalError(String(err?.message || 'No se pudo registrar el abono.'));
      }
    } finally {
      setSubmitting(false);
      if (receipts.length) {
        closePaymentModal();
        onViewReceipt(receipts);
      }
    }
  };

  const handleCopyReminder = async (group) => {
    const text = buildDebtReminderText(group);
    if (!text) return;
    try {
      await copyCustomerText(text);
      setWarning('');
      setCopiedKey(group.customerKey);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === group.customerKey ? null : curr));
      }, 2000);
    } catch {
      setWarning('No se pudo copiar el texto. Revisa los permisos del portapapeles.');
    }
  };

  const handleWhatsApp = (group) => {
    const url = whatsAppLink(group.customerPhone, buildDebtReminderText(group));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="stack-md">
      {warning && <div role="alert" className="alert alert-warning">{warning}</div>}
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

      <div className="search-box" style={{ maxWidth: 420 }}>
        <Search size={16} className="search-box-icon" />
        <input
          type="text"
          className="input"
          placeholder="Buscar cliente, teléfono o folio..."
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

      {filteredGroups.length === 0 ? (
        <div className="empty-state">
          <Users size={28} />
          <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
            {openDebtsByCustomer.length === 0
              ? 'No hay fiados pendientes'
              : 'Sin coincidencias para esa búsqueda'}
          </div>
          <div style={{ fontSize: 13 }}>
            Las ventas a crédito aparecen aquí hasta que se paguen.
          </div>
        </div>
      ) : (
        <div className="cards-grid-2">
          {filteredGroups.map((grp) => {
            const totalBsToday = round2(Number(grp.totalDueUsd || 0) * Number(activeRate || 0));
            const salesList = Array.isArray(grp.sales) ? grp.sales : [];
            const isCopied = copiedKey === grp.customerKey;

            return (
              <article key={grp.customerKey} className="card card-pad stack-md"
                style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                      {grp.customerName}
                    </h3>
                    {grp.customerPhone ? (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 12.5,
                          color: 'var(--ink-secondary)',
                          marginTop: 3,
                        }}
                        className="mono"
                      >
                        <Phone size={12} />
                        <span>{grp.customerPhone}</span>
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                        Sin teléfono registrado
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--danger)' }}>
                      {formatUsd(Number(grp.totalDueUsd || 0))}
                    </div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                      {formatBs(totalBsToday)}
                    </div>
                  </div>
                </div>

                {/* Pending Sales List */}
                <div
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: '8px 10px',
                  }}
                  className="stack-sm"
                >
                  {salesList.map((s) => {
                    const dateStr = formatCaracasDateTime(s.createdAt).split(',')[0];
                    return (
                      <div
                        key={s.id}
                        className="stack-sm"
                        style={{
                          padding: '6px 0',
                          borderBottom: '1px solid var(--border)',
                          fontSize: 12.5,
                        }}
                      >
                        <div className="row-between">
                          <div>
                            <div style={{ fontWeight: 700 }} className="mono">
                              {s.folio || s.id}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Clock size={11} />
                              <span>
                                {dateStr} · Total {formatUsd(Number(s.totalUsd || 0))} · Abonado{' '}
                                {formatUsd(Number(s.paidUsd || 0))}
                              </span>
                            </div>
                          </div>

                          <div className="row-gap">
                            <span className="mono" style={{ fontWeight: 700, color: 'var(--danger)' }}>
                              {formatUsd(Number(s.balanceDueUsd ?? s.balanceUsd ?? 0))}
                            </span>
                            <button
                              type="button"
                              className="btn btn-outline btn-xs"
                              onClick={() => openPaymentModal(grp, s.id)}
                            >
                              Abonar
                            </button>
                          </div>
                        </div>
                        <AbonoHistory sale={s} onView={onViewReceipt} />
                      </div>
                    );
                  })}
                </div>

                <div className="row-gap">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => openPaymentModal(grp, null)}
                  >
                    <DollarSign size={14} />
                    <span>Registrar Abono</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    onClick={() => handleWhatsApp(grp)}
                  >
                    <Share2 size={14} />
                    <span>Cobrar por WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => handleCopyReminder(grp)}
                    title="Copiar texto de cobro"
                  >
                    {isCopied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Registrar Abono */}
      {activeGroup && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePaymentModal();
          }}
        >
          <div className="modal-panel" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h3 className="modal-title">
                <DollarSign size={18} color="var(--accent)" />
                <span>Registrar Abono</span>
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={closePaymentModal}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmAbono} className="modal-body stack-md">
              {modalError && (
                <div className="alert alert-danger">
                  <div className="alert-content">
                    <AlertTriangle size={15} />
                    <span>{modalError}</span>
                  </div>
                </div>
              )}

              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{activeGroup.customerName}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                  Deuda total actual:{' '}
                  <strong className="mono" style={{ color: 'var(--danger)' }}>
                    {formatUsd(Number(activeGroup.totalDueUsd || 0))}
                  </strong>{' '}
                  ({formatBs(round2(Number(activeGroup.totalDueUsd || 0) * Number(activeRate || 0)))})
                </div>
              </div>

              {(activeGroup.sales || []).length > 1 && (
                <div>
                  <label className="field-label">Aplicar abono a</label>
                  <select
                    className="select"
                    value={targetSaleId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTargetSaleId(nextId);
                      if (nextId === 'all') {
                        setAbonoAmount(String(round2(activeGroup.totalDueUsd)));
                      } else {
                        const found = (activeGroup.sales || []).find((s) => s.id === nextId);
                        if (found) setAbonoAmount(String(round2(found.balanceDueUsd ?? found.balanceUsd ?? 0)));
                      }
                      setAbonoCurrency('USD');
                    }}
                  >
                    <option value="all">
                      Todas las notas abiertas ({formatUsd(activeGroup.totalDueUsd)})
                    </option>
                    {(activeGroup.sales || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.folio || s.id} - Saldo {formatUsd(Number(s.balanceDueUsd ?? s.balanceUsd ?? 0))}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-grid-2">
                <div>
                  <div className="row-between" style={{ marginBottom: 5 }}>
                    <label className="field-label" style={{ margin: 0 }}>
                      Monto del abono
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs mono"
                      onClick={() => {
                        if (abonoCurrency === 'USD') {
                          const usd = numVe(abonoAmount);
                          setAbonoCurrency('BS');
                          if (usd > 0 && activeRate > 0) {
                            setAbonoAmount(String(round2(usd * activeRate)));
                          }
                        } else {
                          const bs = numVe(abonoAmount);
                          setAbonoCurrency('USD');
                          if (bs > 0 && activeRate > 0) {
                            setAbonoAmount(String(round2(bs / activeRate)));
                          }
                        }
                      }}
                    >
                      {abonoCurrency}
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="input mono"
                    value={abonoAmount}
                    onChange={(e) => setAbonoAmount(e.target.value)}
                    required
                  />
                  {numVe(abonoAmount) > 0 && activeRate > 0 && (
                    <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                      {abonoCurrency === 'USD'
                        ? `Equivale a ${formatBs(round2(numVe(abonoAmount) * activeRate))}`
                        : `Equivale a ${formatUsd(round2(numVe(abonoAmount) / activeRate))}`}
                    </div>
                  )}
                </div>

                <div>
                  <label className="field-label">Metodo de pago</label>
                  <select
                    className="select"
                    value={abonoMethod}
                    onChange={(e) => {
                      const nextMethod = e.target.value;
                      setAbonoMethod(nextMethod);
                      if (nextMethod !== 'pago_movil') clearAbonoProof();
                    }}
                  >
                    {ABONO_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {abonoMethod === 'pago_movil' && activePagoMovilAccounts.length > 0 && (
                <div
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                    padding: '9px 11px',
                    backgroundColor: 'var(--surface-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <label className="field-label" style={{ margin: 0 }}>
                    Cuenta receptora Pago Movil
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {activePagoMovilAccounts.map((acc) => {
                      const isSelected = selectedAbonoAccount?.id === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setAbonoAccountId(acc.id)}
                          aria-pressed={isSelected}
                          className={isSelected ? 'btn btn-primary btn-xs' : 'btn btn-outline btn-xs'}
                          style={{
                            flex: '1 1 auto',
                            justifyContent: 'center',
                            fontWeight: 700,
                          }}
                        >
                          {isSelected && <Check size={12} />}
                          <span>{acc.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {selectedAbonoAccount && (selectedAbonoAccount.phone || selectedAbonoAccount.bank) && (
                    <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      {[
                        selectedAbonoAccount.bank,
                        selectedAbonoAccount.phone,
                        selectedAbonoAccount.cedula ? `CI ${selectedAbonoAccount.cedula}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              )}

              {abonoMethod === 'pago_movil' && (
                <div className="ocr-proof-box">
                  <div className="ocr-proof-header">
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                      Capture de Pago Movil (opcional)
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <label
                        className="btn btn-outline btn-xs"
                        style={{ cursor: abonoProofLoading ? 'wait' : 'pointer' }}
                      >
                        <Camera size={12} />
                        <span>{abonoProofLoading ? 'Leyendo...' : 'Leer capture'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          style={{ display: 'none' }}
                          disabled={abonoProofLoading}
                          onChange={handleAbonoProofFile}
                        />
                      </label>
                      {(abonoProofPill || abonoProofHash) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={clearAbonoProof}
                          aria-label="Quitar capture"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                  {(abonoProofPreview || abonoProofPill) && (
                    <div className="ocr-proof-preview">
                      {abonoProofPreview && (
                        <img src={abonoProofPreview} alt="Capture" className="ocr-proof-thumb" />
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {abonoProofPill && (
                          <span
                            className={`ocr-status-pill ${abonoProofPill.tone}`}
                            style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                            title={abonoProofPill.pillText}
                          >
                            {abonoProofPill.pillText}
                          </span>
                        )}
                        {abonoProofPill?.detailText && (
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                            {abonoProofPill.detailText}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="field-label">Referencia (opcional)</label>
                <input
                  type="text"
                  className="input mono"
                  placeholder="Numero de referencia o comprobante"
                  value={abonoRef}
                  onChange={(e) => setAbonoRef(e.target.value)}
                />
              </div>

              <div>
                <label className="field-label">Nota (opcional)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ej. Abono parcial en tienda"
                  value={abonoNotes}
                  onChange={(e) => setAbonoNotes(e.target.value)}
                />
              </div>

              <div className="modal-footer" style={{ margin: '0 -18px -16px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={closePaymentModal}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  <Check size={15} />
                  <span>{submitting ? 'Guardando...' : 'Confirmar Abono'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
