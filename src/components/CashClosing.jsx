import { useMemo, useState } from 'react';
import { Check, Clock, Image as ImageIcon, Trash2, Wallet, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { computeClosingTotals, parseClosingAmount, reconcileCash } from '../lib/cashClosing.js';
import { can, ACTIONS } from '../lib/permissions.js';
import { formatBs, formatCaracasDateTime, formatUsd } from '../lib/rates.js';
import { renderCashClosingPngBlob, shareOrDownloadPng } from '../lib/receiptCanvas.js';

const CURRENCIES = [
  { label: 'USD', key: 'UsdCash', format: formatUsd },
  { label: 'Bs', key: 'BsCash', format: formatBs },
];

function ActButton({ closing }) {
  const { settings } = useStore();
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setError('');
    setPreparing(true);
    try {
      const blob = await renderCashClosingPngBlob(closing, settings);
      await shareOrDownloadPng(
        blob, `acta-caja-${closing.dateKey}-${closing.id}.png`,
        `Cierre de caja de ${closing.businessName}`, closing.periodLabel,
      );
    } catch (err) {
      if (err?.name !== 'AbortError') setError(err.message || 'No se pudo generar el acta.');
    } finally {
      setPreparing(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-outline btn-sm" disabled={preparing} onClick={download}>
        <ImageIcon size={15} /> {preparing ? 'Generando...' : 'Acta PNG'}
      </button>
      {error && <small role="alert" style={{ color: 'var(--danger)' }}>{error}</small>}
    </>
  );
}

function Difference({ label, value, format }) {
  const exact = value === 0;
  const tone = exact ? 'exact' : value > 0 ? 'surplus' : 'shortage';
  return (
    <div className={`closing-diff-row ${tone}`}>
      <span>{label} · {exact ? 'Cuadre exacto' : value > 0 ? 'Sobrante' : 'Faltante'}</span>
      <strong className="mono">{format(Math.abs(value))}</strong>
    </div>
  );
}

function AmountRow({ label, children }) {
  return (
    <div className="row-between">
      <span>{label}</span>
      <strong className="mono">{children}</strong>
    </div>
  );
}

export function CashClosingModal({ onClose }) {
  const { sales, expenses, settings, activeRate, createCashClosing } = useStore();
  const [openedAt] = useState(() => new Date().toISOString());
  const [inputs, setInputs] = useState({
    openingUsdCash: '', openingBsCash: '', countedUsdCash: '', countedBsCash: '',
  });
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const totals = useMemo(
    () => computeClosingTotals({ sales, expenses, settings, activeRate, nowIso: openedAt }),
    [sales, expenses, settings, activeRate, openedAt],
  );
  const amounts = Object.fromEntries(Object.entries(inputs).map(([name, text]) => [
    name, parseClosingAmount(name.startsWith('opening') && !text ? 0 : text),
  ]));
  const reconciliation = reconcileCash(totals, amounts);

  const submit = async (event) => {
    event.preventDefault();
    if (saving || saved) return;
    setSaving(true);
    setError('');
    try {
      setSaved(await createCashClosing({ ...amounts, notes, dateKey: totals.dateKey }));
    } catch (err) {
      setError(err.message || 'No se pudo guardar el cierre.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onKeyDown={(event) => {
      if (event.key === 'Escape' && !saving) onClose();
    }}>
      <form className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="closing-title" onSubmit={submit}>
        <div className="modal-header">
          <h2 id="closing-title" className="modal-title">
            {saved ? <Check size={18} /> : <Wallet size={18} />}
            {saved ? 'Cierre guardado' : 'Arqueo de caja'}
          </h2>
          <button type="button" className="icon-btn" aria-label="Cerrar ventana" disabled={saving} onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        {saved ? (
          <div className="modal-body stack-md">
            <span>{formatCaracasDateTime(saved.createdAt)} · {saved.closedByName || saved.closedByEmail || 'Operador'}</span>
            {CURRENCIES.map(({ key, label, format }) => (
              <Difference key={key} label={label} format={format} value={saved[`diff${key}`]} />
            ))}
          </div>
        ) : (
          <div className="modal-body stack-md">
            <small>Desde las 00:00 de hoy, hora de Caracas. Cada cierre incluye todos los movimientos del día.</small>
            {CURRENCIES.map(({ label, key, format }) => {
              const opening = `opening${key}`;
              const counted = `counted${key}`;
              const hasOpening = Number.isFinite(amounts[opening]);
              const hasCount = Number.isFinite(amounts[counted]);
              return (
                <div className="closing-reconcile-box" key={key}>
                  <strong>Efectivo {label}</strong>
                  <div className="split-mini-grid">
                    {[opening, counted].map((name) => (
                      <div key={name}>
                        <label className="field-label" htmlFor={name}>
                          {name === opening ? 'Fondo inicial' : 'Contado'} {label}
                        </label>
                        <input
                          id={name} name={name} className="input mono" type="text" inputMode="decimal"
                          autoFocus={name === 'openingUsdCash'} placeholder="0,00" maxLength={20}
                          required={name === counted} value={inputs[name]}
                          aria-invalid={!!inputs[name] && !Number.isFinite(amounts[name])}
                          onChange={(event) => {
                            const text = event.target.value;
                            setInputs((prev) => ({ ...prev, [name]: text }));
                            setError('');
                          }}
                        />
                      </div>
                    ))}
                  </div>
                  <small className="row-between">
                    <span>Cobros netos {format(totals[`collected${key}`])}</span>
                    <span>Gastos {format(totals[`expenses${key}`])}</span>
                  </small>
                  {hasOpening && <AmountRow label="Esperado">{format(reconciliation[`expected${key}`])}</AmountRow>}
                  <div aria-live="polite">
                    {hasOpening && hasCount ? (
                      <Difference label={label} value={reconciliation[`diff${key}`]} format={format} />
                    ) : (
                      <small>{!hasOpening || inputs[counted] ? 'Revisa el monto. Usa números positivos o cero.' : 'Escribe cero si no hay efectivo.'}</small>
                    )}
                  </div>
                </div>
              );
            })}
            <div className="closing-reconcile-box">
              <AmountRow label="Cobros digitales netos">{formatUsd(totals.totalDigitalUsd)}</AmountRow>
              {totals.pagoMovilByAccount.map((account) => (
                <AmountRow key={account.id} label={`Pago Móvil · ${account.label}`}>{formatBs(account.bs)}</AmountRow>
              ))}
              <AmountRow label="Zelle">{formatUsd(totals.zelleUsd)}</AmountRow>
              <AmountRow label="Punto de venta">{formatBs(totals.puntoBs)}</AmountRow>
            </div>
            <div>
              <label className="field-label" htmlFor="closing-notes">Observaciones del cierre</label>
              <textarea id="closing-notes" className="textarea" rows={2} maxLength={500}
                value={notes} onChange={(event) => setNotes(event.target.value)} />
            </div>
          </div>
        )}
        <div className="modal-footer">
          {error && <small role="alert" style={{ color: 'var(--danger)' }}>{error}</small>}
          {saved ? (
            <>
              <ActButton closing={saved} />
              <button type="button" className="btn btn-primary" onClick={onClose}>Listo</button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-outline" disabled={saving} onClick={onClose}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Check size={16} /> {saving ? 'Guardando...' : 'Guardar cierre'}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}

export function CashClosingHistory() {
  const { closings = [], role, isDemo, deleteCashClosing } = useStore();
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const canDelete = can(role, ACTIONS.SETTINGS_MANAGE, { isDemo });
  const sorted = useMemo(() => [...closings].sort(
    (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
  ), [closings]);

  const remove = async (closing) => {
    if (!canDelete || !window.confirm(`¿Eliminar el cierre del ${formatCaracasDateTime(closing.createdAt)}?`)) return;
    setError('');
    try {
      await deleteCashClosing(closing.id);
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el cierre.');
    }
  };

  return (
    <section className="card card-pad stack-md">
      <h2 className="card-title" style={{ margin: 0 }}>
        <Clock size={17} color="var(--accent)" /> Historial de cierres de caja
      </h2>
      {error && <small role="alert" style={{ color: 'var(--danger)' }}>{error}</small>}
      {!sorted.length && <small>Aún no hay cierres guardados.</small>}
      <div className="closing-history-list">
        {(expanded ? sorted : sorted.slice(0, 5)).map((closing) => (
          <article className="closing-history-card" key={closing.id} style={{ overflowWrap: 'anywhere' }}>
            <div className="stack-sm" style={{ flex: '1 1 250px', minWidth: 0 }}>
              <strong>{formatCaracasDateTime(closing.createdAt)}</strong>
              <small>{closing.closedByName || closing.closedByEmail || 'Operador'} · Cobrado {formatUsd(closing.totalCollectedUsd)}</small>
              <small>
                Diferencias de caja · {formatUsd(closing.diffUsdCash)} / {formatBs(closing.diffBsCash)}
              </small>
              {closing.notes && <small>{closing.notes}</small>}
            </div>
            <div className="row-gap">
              <ActButton closing={closing} />
              {canDelete && (
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => remove(closing)} style={{ color: 'var(--danger)' }}>
                  <Trash2 size={15} /> Eliminar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {sorted.length > 5 && (
        <button className="btn btn-outline btn-sm" type="button" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Ver últimos cinco' : `Ver todos (${sorted.length})`}
        </button>
      )}
    </section>
  );
}
