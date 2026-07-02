import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { CATEGORIES, UNITS, PARISHES } from '../data/mockData';

const EMPTY = { name: '', category: CATEGORIES[0].id, unit: UNITS[0], stock: 0, goal: 10, parish: PARISHES[0] };

export default function Inventory() {
  const { inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [catFilter, setCatFilter] = useState('Todas');

  const filtered = useMemo(
    () => inventory.filter((i) => catFilter === 'Todas' || i.category === catFilter),
    [inventory, catFilter],
  );

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editing) updateInventoryItem(editing, { ...form, stock: Number(form.stock) || 0, goal: Number(form.goal) || 0 });
    else addInventoryItem(form);
    setForm(EMPTY); setEditing(null); setShowForm(false);
  };

  const startEdit = (i) => {
    setEditing(i.id);
    setForm({ name: i.name, category: i.category, unit: i.unit, stock: i.stock, goal: i.goal, parish: i.parish });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const catIcon = (cat) => (CATEGORIES.find((c) => c.id === cat) || { icon: '📦' }).icon;
  const levelClass = (i) => {
    const pct = Number(i.goal) > 0 ? Number(i.stock) / Number(i.goal) : 1;
    if (pct < 0.25) return 'stock-danger';
    if (pct < 0.6) return 'stock-warn';
    return 'stock-ok';
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">📦 Inventario de Stock Físico</h1>
          <p className="page-sub">Existencias reales del almacén del Refugio Arocha.</p>
        </div>
        <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY); }}>
          {showForm ? '✕ Cerrar' : '+ Nuevo insumo'}
        </button>
      </div>

      {showForm && (
        <div className="panel">
          <h3 className="panel-title">{editing ? '✏️ Editar insumo' : '➕ Nuevo insumo'}</h3>
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Nombre del insumo</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej: Harina de maíz 1kg" autoFocus />
              </div>
              <div className="field">
                <label>Categoría</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c.id}>{c.id}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Unidad</label>
                <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                  {UNITS.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Stock actual</label>
                <input type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
              </div>
              <div className="field">
                <label>Stock ideal (meta)</label>
                <input type="number" min="0" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} />
              </div>
              <div className="field">
                <label>Parroquia</label>
                <select value={form.parish} onChange={(e) => setForm({ ...form, parish: e.target.value })}>
                  {PARISHES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
            </div>
            <button type="submit" className="btn-primary">{editing ? 'Guardar cambios' : 'Agregar al inventario'}</button>
          </form>
        </div>
      )}

      <div className="panel">
        <div className="field" style={{ maxWidth: 260, marginBottom: 14 }}>
          <label>Filtrar por categoría</label>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option>Todas</option>
            {CATEGORIES.map((c) => <option key={c.id}>{c.id}</option>)}
          </select>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Insumo</th><th>Categoría</th><th>Parroquia</th><th>Stock / Meta</th><th>Nivel</th><th /></tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan="6" className="empty-state">No hay insumos en esta categoría.</td></tr>
              ) : filtered.map((i) => {
                const pct = Number(i.goal) > 0 ? Math.min(100, (Number(i.stock) / Number(i.goal)) * 100) : 100;
                const danger = pct < 25;
                return (
                  <tr key={i.id}>
                    <td style={{ fontWeight: 600 }}>{catIcon(i.category)} {i.name}</td>
                    <td>{i.category}</td>
                    <td>{i.parish}</td>
                    <td>
                      <b>{i.stock}</b> <span style={{ color: 'var(--text-3)' }}>/ {i.goal} {i.unit}</span>
                      {danger && <div className="stock-alert">⚠ Desabastecimiento</div>}
                    </td>
                    <td>
                      <div className={`stock-bar ${levelClass(i)}`}><div style={{ width: `${pct}%` }} /></div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn-sm btn-edit" onClick={() => startEdit(i)}>✏️</button>{' '}
                      <button className="btn-sm btn-delete" onClick={() => { if (window.confirm(`¿Eliminar "${i.name}"?`)) deleteInventoryItem(i.id); }}>🗑️</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
