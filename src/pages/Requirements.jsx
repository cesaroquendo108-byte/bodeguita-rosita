import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { URGENCIES, REQ_STATUSES } from '../data/mockData';
import VenezuelaSelectors from '../components/VenezuelaSelectors';

const EMPTY = { item: '', qty: 1, cost: '', urgency: 'Medio', state: 'Miranda', municipality: 'Sucre', parish: 'Petare', status: 'Pendiente' };
const badgeClass = (s) => ({
  'Crítico': 'critico', 'Alto': 'alto', 'Medio': 'medio', 'Bajo': 'bajo',
  'Pendiente': 'pendiente', 'En camino': 'encamino', 'Adquirido': 'adquirido',
}[s] || 'medio');

export default function Requirements() {
  const { requirements, addRequirement, updateRequirement, deleteRequirement, can, canDelete, findDuplicateRequirement } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [parishFilter, setParishFilter] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState('Todos');

  const filtered = useMemo(() => requirements.filter((r) => {
    if (parishFilter !== 'Todas' && r.parish !== parishFilter) return false;
    if (statusFilter !== 'Todos' && r.status !== statusFilter) return false;
    return true;
  }), [requirements, parishFilter, statusFilter]);

  const [dupWarn, setDupWarn] = useState(null);
  const submit = (e) => {
    e.preventDefault();
    if (!form.item.trim()) return;
    if (!editing) {
      const dup = findDuplicateRequirement(form.item);
      if (dup) { setDupWarn(dup); return; }
    }
    setDupWarn(null);
    if (editing) updateRequirement(editing, { ...form, qty: Number(form.qty) || 1, cost: Number(form.cost) || 0 });
    else addRequirement(form);
    setForm(EMPTY); setEditing(null); setShowForm(false);
  };

  const uniqueParishes = useMemo(() => {
    const list = requirements.map(r => r.parish || 'Petare');
    return Array.from(new Set(list)).sort();
  }, [requirements]);

  const startEdit = (r) => {
    setEditing(r.id);
    setForm({ item: r.item, qty: r.qty, cost: r.cost, urgency: r.urgency, state: r.state || 'Miranda', municipality: r.municipality || 'Sucre', parish: r.parish || 'Petare', status: r.status });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">📋 Requerimientos Logísticos</h1>
          <p className="page-sub">Insumos pendientes de compra o donación · Municipio Sucre.</p>
        </div>
        {can('add') && <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY); }}>
          {showForm ? '✕ Cerrar' : '+ Nuevo requerimiento'}
        </button>}
      </div>

      {showForm && can('add') && (
        <div className="panel">
          <h3 className="panel-title">{editing ? '✏️ Editar requerimiento' : '➕ Nuevo requerimiento'}</h3>
          {dupWarn && (
            <div className="verify-row" style={{ borderColor: 'var(--medium-border)', background: 'var(--medium-bg)', marginBottom: 12 }}>
              <span>⚠️</span>
              <span className="detail" style={{ color: 'var(--medium)' }}>
                Ya existe un requerimiento activo de <b>"{dupWarn.item}"</b> creado por {dupWarn.createdBy || 'alguien'} el {dupWarn.date} en estado: <b>{dupWarn.status}</b>. Edita ese en lugar de duplicarlo.
              </span>
              <button type="button" className="btn-sm btn-edit" onClick={() => setDupWarn(null)}>Entendido</button>
            </div>
          )}
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Insumo</label>
                <input value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} placeholder="Ej: Colchonetas" autoFocus />
              </div>
              <div className="field">
                <label>Cantidad meta</label>
                <input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
              </div>
              <div className="field">
                <label>Costo estimado (USD)</label>
                <input type="number" min="0" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="0.00" />
              </div>
              <div className="field">
                <label>Urgencia</label>
                <select value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}>
                  {URGENCIES.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
              <VenezuelaSelectors
                stateValue={form.state}
                municipalityValue={form.municipality}
                parishValue={form.parish}
                onChange={({ state, municipality, parish }) => setForm({ ...form, state, municipality, parish })}
              />
              <div className="field">
                <label>Estado</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {REQ_STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <button type="submit" className="btn-primary">{editing ? 'Guardar cambios' : 'Crear requerimiento'}</button>
          </form>
        </div>
      )}

      <div className="panel">
        <div className="form-row" style={{ marginBottom: 12, maxWidth: 480 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Parroquia</label>
            <select value={parishFilter} onChange={(e) => setParishFilter(e.target.value)}>
              <option>Todas</option>
              {uniqueParishes.map((p) => <option key={p}>{p}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Estado</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option>Todos</option>
              {REQ_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Insumo</th><th>Cantidad</th><th>Costo est.</th><th>Urgencia</th><th>Parroquia</th><th>Estado</th><th /></tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan="7" className="empty-state">No hay requerimientos con esos filtros.</td></tr>
              ) : filtered.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.item}</td>
                  <td>{r.qty}</td>
                  <td>${Number(r.cost).toFixed(2)}</td>
                  <td><span className={`badge ${badgeClass(r.urgency)}`}>{r.urgency}</span></td>
                  <td>{r.parish || 'Petare'} ({r.state || 'Miranda'})</td>
                  <td>
                    <select
                      className="badge"
                      style={{ background: 'var(--card-2)', color: 'var(--text-1)', border: '1px solid var(--border-strong)', cursor: 'pointer' }}
                      value={r.status}
                      onChange={(e) => updateRequirement(r.id, { status: e.target.value })}
                      disabled={!can('edit')}
                    >
                      {REQ_STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {can('edit') && <button className="btn-sm btn-edit" onClick={() => startEdit(r)}>✏️</button>}{' '}
                    {canDelete && <button className="btn-sm btn-delete" onClick={() => { if (window.confirm(`¿Eliminar "${r.item}"?`)) deleteRequirement(r.id); }}>🗑️</button>}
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
