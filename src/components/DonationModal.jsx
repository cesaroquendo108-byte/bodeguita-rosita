import { useState } from 'react';
import { useApp } from '../context/AppContext';

export default function DonationModal({ need, onClose }) {
  const { commitDonation, orgById } = useApp();
  const org = orgById(need.orgId);
  const remaining = Math.max(1, need.goal - need.received - need.inTransit);
  const [form, setForm] = useState({ name: '', phone: '', qty: 1 });
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Indica tu nombre para coordinar la entrega.');
    if (!form.phone.trim()) return setError('Indica un teléfono de contacto.');
    const qty = Number(form.qty);
    if (!qty || qty < 1) return setError('La cantidad debe ser al menos 1.');
    commitDonation(need.id, { ...form, qty });
    setDone(true);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <button className="modal-close" onClick={onClose} aria-label="Cerrar">✕</button>
          {!done ? (
            <>
              <h3>🤝 Comprometer ayuda</h3>
              <p className="modal-sub">
                <b style={{ color: 'var(--text-1)' }}>{need.title}</b>
                {org && <> · {org.name} ({org.city}, {org.state})</>}
              </p>
            </>
          ) : null}
        </div>

        {done ? (
          <div className="success-check">
            <div className="circle">✓</div>
            <h4>¡Compromiso registrado!</h4>
            <p>
              Gracias, <b style={{ color: 'var(--text-1)' }}>{form.name}</b>. Tu aporte de{' '}
              <b style={{ color: 'var(--accent)' }}>{form.qty} unidad(es)</b> quedó marcado como
              «en camino». {org && <>Coordina la entrega con <b style={{ color: 'var(--text-1)' }}>{org.contactName}</b> · {org.contactPhone}.</>}
            </p>
            <button className="btn-primary" style={{ marginTop: 20 }} onClick={onClose}>Entendido</button>
          </div>
        ) : (
          <form onSubmit={submit}>
            {error && <div className="login-err">{error}</div>}
            <div className="field">
              <label>Tu nombre</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nombre y apellido"
                autoFocus
              />
            </div>
            <div className="field">
              <label>Teléfono de contacto</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="04XX-XXXXXXX"
                inputMode="tel"
              />
            </div>
            <div className="field">
              <label>Cantidad a donar (faltan {remaining})</label>
              <input
                type="number"
                min="1"
                value={form.qty}
                onChange={(e) => setForm({ ...form, qty: e.target.value })}
              />
            </div>
            <button type="submit" className="btn-primary">Confirmar compromiso</button>
          </form>
        )}
      </div>
    </div>
  );
}
