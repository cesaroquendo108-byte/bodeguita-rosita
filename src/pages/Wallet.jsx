import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { WALLET_CATEGORIES } from '../data/mockData';
import { exportToCSV, exportToExcel } from '../utils/csv';

const EMPTY = { concept: '', amount: '', type: 'Ingreso', currency: 'USD', category: WALLET_CATEGORIES[0] };

export default function Wallet() {
  const { wallet, treasury, transactions, addTransaction, deleteTransaction, canWallet, rates, setManualExchangeRate } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [editRate, setEditRate] = useState(false);
  const [rateInput, setRateInput] = useState('');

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
          <h1 className="page-title">💰 Billetera Logística y Tesorería</h1>
          <p className="page-sub">Caja del refugio, valor del inventario y déficit de donación.</p>
        </div>
      </div>

      {rates?.rate && (
        <div className="panel" style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', padding: '14px 20px' }}>
          <span style={{ fontSize: '1.3rem' }}>💱</span>
          <div style={{ flex: 1, minWidth: 220 }}>
            <b>Tasa del día: Bs. {fmt(rates.rate)} por USD
              {rates.previousRate > 0 && (() => {
                const pct = ((rates.rate - rates.previousRate) / rates.previousRate) * 100;
                if (pct > 0) return <span style={{ color: 'var(--low)', marginLeft: 8, fontSize: '0.9rem', fontWeight: 'bold' }}>▲ +{pct.toFixed(2)}%</span>;
                if (pct < 0) return <span style={{ color: 'var(--critical)', marginLeft: 8, fontSize: '0.9rem', fontWeight: 'bold' }}>▼ {pct.toFixed(2)}%</span>;
                return null;
              })()}
            </b>
            <div style={{ color: 'var(--text-3)', fontSize: '0.76rem' }}>{rates.source} · {rates.date}{rates.previousRate ? ` · anterior: Bs. ${fmt(rates.previousRate)}` : ''}</div>
          </div>
          <div style={{ color: 'var(--text-2)', fontSize: '0.84rem' }}>
            Saldo total equivalente: <b style={{ color: 'var(--accent)' }}>${fmt(wallet.usd + wallet.bs / rates.rate)}</b>
            <span style={{ color: 'var(--text-3)' }}> · Bs. {fmt(wallet.usd * rates.rate + wallet.bs)}</span>
          </div>
          {canWallet && (
            editRate ? (
              <span style={{ display: 'flex', gap: 6 }}>
                <input
                  type="number" step="0.01" min="0" placeholder={String(rates.rate)}
                  value={rateInput} onChange={(e) => setRateInput(e.target.value)}
                  style={{ width: 110, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', padding: '7px 10px', borderRadius: 8 }}
                />
                <button className="btn-sm btn-edit" onClick={() => { if (Number(rateInput) > 0) setManualExchangeRate(rateInput); setEditRate(false); setRateInput(''); }}>✓</button>
              </span>
            ) : (
              <button className="btn-sm btn-edit" onClick={() => setEditRate(true)}>✏️ Tasa manual</button>
            )
          )}
        </div>
      )}

      <div className="wallet-summary">
        <div className="wallet-box">
          <div className="lbl">Saldo disponible</div>
          <div className="val balance">${fmt(wallet.usd)}</div>
          <div className="bs">Bs. {fmt(wallet.bs)}{rates?.rate ? ` · total ≈ $${fmt(wallet.usd + wallet.bs / rates.rate)}` : ''}</div>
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

      {/* Tesoreria e insumos */}
      <div className="wallet-summary">
        <div className="wallet-box">
          <div className="lbl">📦 Valor del inventario actual</div>
          <div className="val" style={{ color: 'var(--info)' }}>${fmt(treasury.inventoryValue)}</div>
          <div className="bs">stock físico × costo unitario</div>
        </div>
        <div className="wallet-box">
          <div className="lbl">🛒 Costo de insumos faltantes</div>
          <div className="val" style={{ color: 'var(--medium)' }}>${fmt(treasury.deficitCost)}</div>
          <div className="bs">para llegar a la meta de cada insumo</div>
        </div>
        <div className="wallet-box" style={{ 
          borderColor: (treasury.inventoryValue === 0 && treasury.deficitCost === 0 && wallet.usd === 0 && wallet.bs === 0)
            ? 'var(--border-strong)' 
            : (treasury.donationGap > 0 ? 'var(--critical-border)' : 'var(--low-border)') 
        }}>
          <div className="lbl">🎯 Déficit de donación</div>
          <div className="val" style={{ 
            color: (treasury.inventoryValue === 0 && treasury.deficitCost === 0 && wallet.usd === 0 && wallet.bs === 0)
              ? 'var(--text-3)' 
              : (treasury.donationGap > 0 ? 'var(--expense)' : 'var(--income)') 
          }}>
            {(treasury.inventoryValue === 0 && treasury.deficitCost === 0 && wallet.usd === 0 && wallet.bs === 0) 
              ? 'Sin datos' 
              : (treasury.donationGap > 0 ? `$${fmt(treasury.donationGap)}` : '✓ Cubierto')}
          </div>
          <div className="bs">
            {(treasury.inventoryValue === 0 && treasury.deficitCost === 0 && wallet.usd === 0 && wallet.bs === 0)
              ? 'sin inventario ni movimientos' 
              : (treasury.donationGap > 0
                  ? 'capital adicional necesario para cubrir la brecha'
                  : 'el saldo actual alcanza para comprar los faltantes')}
          </div>
        </div>
      </div>

      {canWallet ? (
        <div className="panel">
          <h3 className="panel-title">➕ Registrar movimiento</h3>
          {error && <div className="badge critico" style={{ display: 'inline-block', marginBottom: 10, textTransform: 'none', letterSpacing: 0, padding: 8 }}>{error}</div>}
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Concepto</label>
                <input value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })} placeholder="Ej: Donación de la iglesia / Compra de cloro" />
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
      ) : (
        <div className="panel">
          <p className="empty-state">🔒 Solo la Dueña del refugio puede registrar o modificar movimientos de la billetera.</p>
        </div>
      )}

      <div className="panel">
        <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: 8 }}>
          <span>🧾 Bitácora de movimientos</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="btn-ghost btn-sm" onClick={() => exportToCSV(transactions, [
              { key: 'date', label: 'Fecha y Hora' }, { key: 'concept', label: 'Concepto' },
              { key: 'category', label: 'Categoría' }, { key: 'type', label: 'Tipo' },
              { key: 'currency', label: 'Moneda' }, { key: 'amount', label: 'Monto' },
            ], 'billetera-movimientos')}>📥 Exportar CSV</button>
            <button className="btn-ghost btn-sm" onClick={() => exportToExcel(transactions, [
              { key: 'date', label: 'Fecha y Hora' }, { key: 'concept', label: 'Concepto' },
              { key: 'category', label: 'Categoría' }, { key: 'type', label: 'Tipo' },
              { key: 'currency', label: 'Moneda' }, { key: 'amount', label: 'Monto' },
            ], 'billetera-movimientos')}>📥 Exportar Excel</button>
          </div>
        </h3>
        <input className="search-input" placeholder="Buscar por concepto o categoría..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Tipo</th><th>Monto</th>{canWallet && <th />}</tr>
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
                  {canWallet && (
                    <td>
                      <button
                        className="btn-sm btn-delete"
                        onClick={() => { if (window.confirm(`¿Eliminar "${t.concept}"?`)) deleteTransaction(t.id); }}
                      >🗑️</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
