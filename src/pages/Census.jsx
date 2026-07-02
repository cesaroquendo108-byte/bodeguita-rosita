import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { SEXES, CONDITIONS, PARISHES } from '../data/mockData';

const EMPTY = { name: '', age: '', ci: '', sex: SEXES[0], condition: 'Ninguna', medication: 'Ninguna', parish: PARISHES[0] };

export default function Census() {
  const { people, demographics, addPerson, updatePerson, deletePerson, can, canDelete, medicineStatusFor, requireMedicine } = useArocha();
  const [required, setRequired] = useState({}); // { personId: true } medicinas ya requeridas
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query.trim()) return people;
    const q = query.toLowerCase();
    return people.filter((p) => [p.name, p.ci, p.condition, p.medication].some((f) => String(f).toLowerCase().includes(q)));
  }, [people, query]);

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editing) updatePerson(editing, { ...form, age: Number(form.age) || 0 });
    else addPerson(form);
    setForm(EMPTY); setEditing(null); setShowForm(false);
  };

  const startEdit = (p) => {
    setEditing(p.id);
    setForm({ name: p.name, age: p.age, ci: p.ci, sex: p.sex, condition: p.condition, medication: p.medication, parish: p.parish || PARISHES[0] });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const D = demographics;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🧑‍🤝‍🧑 Censo de Damnificados</h1>
          <p className="page-sub">Registro fiel de cada persona alojada en el Refugio Arocha.</p>
        </div>
        {can('add') && (
          <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY); }}>
            {showForm ? '✕ Cerrar' : '+ Registrar persona'}
          </button>
        )}
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="ico">🧑‍🤝‍🧑</span>
          <div className="num">{D.total}</div>
          <div className="lbl">Total damnificados</div>
          <div className="extra">♀ {D.female} · ♂ {D.male}</div>
        </div>
        <div className="stat-card">
          <span className="ico">🧒</span>
          <div className="num">{D.kids}</div>
          <div className="lbl">Niños (0-12)</div>
          <div className="extra">{D.teens} adolescente(s) 13-17</div>
        </div>
        <div className="stat-card">
          <span className="ico">👨👴</span>
          <div className="num">{D.adults}<span style={{ fontSize: '1rem', color: 'var(--text-3)' }}> / {D.seniors}</span></div>
          <div className="lbl">Adultos / Adultos mayores</div>
          <div className="extra">18-59 / 60+</div>
        </div>
        <div className="stat-card">
          <span className="ico">🚑</span>
          <div className="num" style={{ color: D.medicalAlerts.length ? 'var(--critical)' : 'var(--low)' }}>{D.medicalAlerts.length}</div>
          <div className="lbl">Alertas médicas activas</div>
          <div className="extra">personas con medicación específica</div>
        </div>
      </div>

      {showForm && can('add') && (
        <div className="panel">
          <h3 className="panel-title">{editing ? '✏️ Editar ficha' : '➕ Nueva ficha'}</h3>
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Nombre completo</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nombre y apellido" autoFocus />
              </div>
              <div className="field">
                <label>Edad</label>
                <input type="number" min="0" max="120" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
              </div>
              <div className="field">
                <label>Cédula (C.I.)</label>
                <input value={form.ci} onChange={(e) => setForm({ ...form, ci: e.target.value })} placeholder="12.345.678 o — si es menor" />
              </div>
              <div className="field">
                <label>Sexo</label>
                <select value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
                  {SEXES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Afectación / Condición</label>
                <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>
                  {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Medicación específica</label>
                <input value={form.medication} onChange={(e) => setForm({ ...form, medication: e.target.value })} placeholder='Ej: Losartán 50mg cada 12h, o "Ninguna"' />
              </div>
              <div className="field">
                <label>Parroquia de origen</label>
                <select value={form.parish} onChange={(e) => setForm({ ...form, parish: e.target.value })}>
                  {PARISHES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
            </div>
            <button type="submit" className="btn-primary">{editing ? 'Guardar cambios' : 'Registrar en el censo'}</button>
          </form>
        </div>
      )}

      {D.medicalAlerts.length > 0 && (
        <div className="panel">
          <h3 className="panel-title">🚑 Alertas de salud (cruzadas con el inventario)</h3>
          {D.medicalAlerts.map((p) => {
            const st = medicineStatusFor(p);
            const shortage = st && (!st.found || st.stock <= 0 || st.low);
            return (
              <div className={`verify-row ${shortage ? 'fail' : 'ok'}`} key={p.id} style={{ flexWrap: 'wrap' }}>
                <span className="name">{p.name} ({p.age} años)</span>
                <span className="detail">{p.condition} · 💊 {p.medication}</span>
                {st && (
                  st.found && st.stock > 0 && !st.low
                    ? <span className="badge adquirido" style={{ textTransform: 'none' }}>✓ En stock ({st.stock} {st.unit})</span>
                    : <span className="missing">⚠ {st.label}{st.found ? ` (${st.stock})` : ''}</span>
                )}
                {shortage && can('add') && (
                  required[p.id]
                    ? <span className="badge adquirido" style={{ textTransform: 'none' }}>✓ Requerido</span>
                    : (
                      <button
                        className="btn-sm btn-edit"
                        onClick={() => { requireMedicine(p.medication); setRequired((prev) => ({ ...prev, [p.id]: true })); }}
                      >
                        ➕ Requerir {p.medication.split(' ')[0]}
                      </button>
                    )
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="panel">
        <h3 className="panel-title">📇 Registro ({filtered.length})</h3>
        <input className="search-input" placeholder="Buscar por nombre, C.I., condición o medicina..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Nombre</th><th>Edad</th><th>C.I.</th><th>Sexo</th><th>Afectación</th><th>Medicación</th><th /></tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan="7" className="empty-state">Sin registros.</td></tr>
              ) : filtered.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>{p.name}</td>
                  <td>{p.age}</td>
                  <td>{p.ci}</td>
                  <td>{p.sex === 'Femenino' ? '♀' : '♂'} {p.sex}</td>
                  <td>{p.condition === 'Ninguna' ? <span style={{ color: 'var(--text-3)' }}>—</span> : <span className="badge critico" style={{ textTransform: 'none' }}>{p.condition}</span>}</td>
                  <td style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}>{p.medication}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {can('edit') && <button className="btn-sm btn-edit" onClick={() => startEdit(p)}>✏️</button>}{' '}
                    {canDelete && <button className="btn-sm btn-delete" onClick={() => { if (window.confirm(`¿Eliminar la ficha de "${p.name}"?`)) deletePerson(p.id); }}>🗑️</button>}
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
