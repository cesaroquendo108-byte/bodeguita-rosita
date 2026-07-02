import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { DAYS } from '../data/mockData';

const EMPTY = { title: '', day: DAYS[0], time: '', materialsText: '' };

/** "Hojas blancas (resma) x1, Colores (caja x12) x3" -> [{name, qty}] */
function parseMaterials(text) {
  return text.split(',').map((part) => {
    const m = part.trim().match(/^(.*?)(?:\s*[x×]\s*(\d+))?$/i);
    if (!m || !m[1].trim()) return null;
    return { name: m[1].trim(), qty: Number(m[2]) || 1 };
  }).filter(Boolean);
}

export default function Activities() {
  const { activities, addActivity, updateActivity, deleteActivity, consumeActivityMaterials, inventory, can, canDelete, demographics } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const materials = parseMaterials(form.materialsText || '');
    if (editing) updateActivity(editing, { title: form.title, day: form.day, time: form.time, materials });
    else addActivity({ title: form.title, day: form.day, time: form.time, materials });
    setForm(EMPTY); setEditing(null); setShowForm(false);
  };

  const startEdit = (a) => {
    setEditing(a.id);
    setForm({
      title: a.title, day: a.day, time: a.time,
      materialsText: (a.materials || []).map((m) => `${m.name} x${m.qty}`).join(', '),
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const materialAvailable = (m) => {
    const item = inventory.find((i) => i.name.trim().toLowerCase() === m.name.trim().toLowerCase());
    return item && Number(item.stock) >= Number(m.qty);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🎨 Sección Infantil y Recreativa</h1>
          <p className="page-sub">
            Agenda de actividades para los {demographics.kids + demographics.teens} niño(s) y adolescente(s) del refugio.
            Los materiales se vinculan al inventario.
          </p>
        </div>
        {can('add') && (
          <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY); }}>
            {showForm ? '✕ Cerrar' : '+ Nueva actividad'}
          </button>
        )}
      </div>

      {showForm && can('add') && (
        <div className="panel">
          <h3 className="panel-title">{editing ? '✏️ Editar actividad' : '➕ Nueva actividad'}</h3>
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Actividad</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ej: Taller de lectura" autoFocus />
              </div>
              <div className="field">
                <label>Día</label>
                <select value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })}>
                  {DAYS.map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Hora</label>
                <input value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} placeholder="Ej: 10:00 a. m." />
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Materiales del inventario (nombre x cantidad, separados por coma)</label>
                <input value={form.materialsText} onChange={(e) => setForm({ ...form, materialsText: e.target.value })} placeholder="Ej: Hojas blancas (resma) x1, Colores (caja x12) x3" />
              </div>
            </div>
            <button type="submit" className="btn-primary">{editing ? 'Guardar cambios' : 'Agendar actividad'}</button>
          </form>
        </div>
      )}

      {DAYS.map((day) => {
        const dayActs = activities.filter((a) => a.day === day);
        if (dayActs.length === 0) return null;
        return (
          <div className="panel" key={day}>
            <h3 className="panel-title">📅 {day}</h3>
            {dayActs.map((a) => (
              <div className="verify-row ok" key={a.id} style={{ flexWrap: 'wrap' }}>
                <span className="name">{a.title}</span>
                <span className="detail">🕒 {a.time || 'por definir'}</span>
                {(a.materials || []).length > 0 && (
                  <span className="detail">
                    🧺 {a.materials.map((m) => (
                      <span key={m.name} style={{ color: materialAvailable(m) ? 'inherit' : 'var(--critical)', marginRight: 8 }}>
                        {m.name} ×{m.qty}{!materialAvailable(m) && ' ⚠'}
                      </span>
                    ))}
                  </span>
                )}
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  {(a.materials || []).length > 0 && can('edit') && (
                    a.consumed
                      ? <span className="badge adquirido">✓ Materiales descontados</span>
                      : <button className="btn-sm btn-edit" onClick={() => consumeActivityMaterials(a.id)}>📦 Descontar del inventario</button>
                  )}
                  {can('edit') && <button className="btn-sm btn-edit" onClick={() => startEdit(a)}>✏️</button>}
                  {canDelete && <button className="btn-sm btn-delete" onClick={() => { if (window.confirm(`¿Eliminar "${a.title}"?`)) deleteActivity(a.id); }}>🗑️</button>}
                </span>
              </div>
            ))}
          </div>
        );
      })}

      {activities.length === 0 && (
        <div className="panel"><p className="empty-state">Aún no hay actividades agendadas.</p></div>
      )}
    </>
  );
}
