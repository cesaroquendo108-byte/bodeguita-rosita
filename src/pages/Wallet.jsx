import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { WALLET_CATEGORIES } from '../data/mockData';

const EMPTY = { concept: '', amount: '', type: 'Ingreso', currency: 'USD', category: WALLET_CATEGORIES[0] };

export default function Wallet() {
  const { wallet, transactions, addTransaction, deleteTransaction } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!form.concept.trim()) return setError('Indica el concepto del movimiento.');
    if (!Number(form.amount) || Number(form.amount) <= 0) return setError('El monto debe ser mayor que cero.');
    addTransaction(form);
    setForm(EMPTY);
    setError('');
  };

  const filtered = useMemo(() => {
    if (!query.trim()) return transactions;
    const q = query.toLowerCase();
    return transactions.filter((t) => t.concept.toLowerCase().includes(q) || t.category.toLowerCase().includes(q));
  }, [transactions, query]);

  const fmt = (n) => Number(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">💰 Billetera Logística</h1>
          <p className="page-sub">Caja chica del refugio: donativos, subvenciones y gastos operativos.</p>
        </div>
      </div>

      <div className="wallet-summary">
        <div className="wallet-box">
          <div className="lbl">Saldo disponible</div>
          <div className="val balance">${fmt(wallet.usd)}</div>
          <div className="bs">Bs. {fmt(wallet.bs)}</div>
        </div>
        <div className="wallet-box">
          <div className="lbl">Total ingresos</div>
          <div className="val in">+${fmt(wallet.income.usd)}</div>
          <div className="bs">+Bs. {fmt(wallet.income.bs)}</div>
        </div>
        <div className="wallet-box">
          <div className="lbl">Total gastos</div>
          <div className="val out">−${fmt(wallet.expense.usd)}</div>
          <div className="bs">−Bs. {fmt(wallet.expense.bs)}</div>
        </div>
      </div>

      <div className="panel">
        <h3 className="panel-title">➕ Registrar movimiento</h3>
        {error && <div className="badge critico" style={{ display: 'inline-block', marginBottom: 10, textTransform: 'none', letterSpacing: 0, padding: 8 }}>{error}</div>}
        <form onSubmit={submit}>
          <div className="form-row">
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Concepto</label>
              <input value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })} placeholder="Ej: Compra de gas doméstico" />
            </div>
            <div className="field">
              <label>Monto</label>
              <input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
            </div>
            <div className="field">
              <label>Tipo</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option>Ingreso</option>
                <option>Egreso</option>
              </select>
            </div>
            <div className="field">
              <label>Moneda</label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                <option>USD</option>
                <option>Bs</option>
              </select>
            </div>
            <div className="field">
              <label>Categoría</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {WALLET_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <button type="submit" className="btn-primary">Guardar movimiento</button>
        </form>
      </div>

      <div className="panel">
        <h3 className="panel-title">🧾 Bitácora de movimientos</h3>
        <input className="search-input" placeholder="Buscar por concepto o categoría..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Tipo</th><th>Monto</th><th /></tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan="6" className="empty-state">Sin movimientos.</td></tr>
              ) : filtered.map((t) => (
                <tr key={t.id}>
                  <td style={{ color: 'var(--text-3)', fontSize: '0.78rem' }}>{t.date}</td>
                  <td style={{ fontWeight: 600 }}>{t.concept}</td>
                  <td>{t.category}</td>
                  <td><span className={`badge ${t.type.toLowerCase()}`}>{t.type}</span></td>
                  <td className={`amount ${t.type === 'Ingreso' ? 'in' : 'out'}`}>
                    {t.type === 'Ingreso' ? '+' : '−'}{t.currency === 'USD' ? '$' : 'Bs. '}{fmt(t.amount)}
                  </td>
                  <td>
                    <button
                      className="btn-sm btn-delete"
                      onClick={() => { if (window.confirm(`¿Eliminar "${t.concept}"?`)) deleteTransaction(t.id); }}
                    >🗑️</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
