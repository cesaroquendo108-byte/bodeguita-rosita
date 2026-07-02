import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { DAYS, SHIFT_TYPES } from '../data/mockData';

const TYPE_ICONS = { 'Cocina': '🍳', 'Limpieza Baños': '🚻', 'Limpieza Común': '🧹', 'Seguridad': '🛡️' };

export default function Shifts() {
  const { shifts, assignShift, removeFromShift, people, can } = useArocha();
  const [picker, setPicker] = useState(null); // { day, type }
  const canAssign = can('shift.assign');

  const shiftFor = (day, type) => shifts.find((s) => s.day === day && s.type === type);
  const adultsAndTeens = people.filter((p) => p.age >= 14 && p.presence !== 'Egresado');
  const personName = (id) => (people.find((p) => p.id === id) || { name: '(desconocido)' }).name;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🗓️ Guardias Comunitarias</h1>
          <p className="page-sub">Turnos de cocina, limpieza y seguridad repartidos entre los adultos del refugio.</p>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr><th>Día</th>{SHIFT_TYPES.map((t) => <th key={t}>{TYPE_ICONS[t]} {t}</th>)}</tr>
          </thead>
          <tbody>
            {DAYS.map((day) => (
              <tr key={day}>
                <td style={{ fontWeight: 700, color: 'var(--accent-light)' }}>{day}</td>
                {SHIFT_TYPES.map((type) => {
                  const s = shiftFor(day, type);
                  return (
                    <td key={type} style={{ verticalAlign: 'top', minWidth: 130 }}>
                      {(s?.peopleIds || []).map((pid) => (
                        <span key={pid} className="badge bajo" style={{ display: 'inline-flex', gap: 5, alignItems: 'center', margin: '2px 4px 2px 0', textTransform: 'none' }}>
                          {personName(pid)}
                          {canAssign && <button style={{ background: 'none', color: 'var(--critical)', fontWeight: 700 }} onClick={() => removeFromShift(day, type, pid)}>✕</button>}
                        </span>
                      ))}
                      {canAssign && (
                        <button className="btn-sm btn-edit" style={{ display: 'block', marginTop: 4 }} onClick={() => setPicker({ day, type })}>+ asignar</button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {picker && (
        <div className="modal-overlay" onClick={() => setPicker(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setPicker(null)}>✕</button>
            <h3>{TYPE_ICONS[picker.type]} {picker.type} · {picker.day}</h3>
            <p style={{ color: 'var(--text-2)', fontSize: '0.84rem', marginBottom: 12 }}>Toca a la persona para asignarla al turno.</p>
            {adultsAndTeens.length === 0 ? (
              <p className="empty-state">No hay personas de 14+ años en el censo.</p>
            ) : adultsAndTeens.map((p) => {
              const assigned = (shiftFor(picker.day, picker.type)?.peopleIds || []).includes(p.id);
              return (
                <button key={p.id} className="btn-ghost" disabled={assigned}
                  style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 6, opacity: assigned ? 0.5 : 1 }}
                  onClick={() => { assignShift(picker.day, picker.type, p.id); setPicker(null); }}>
                  {p.name} <span style={{ color: 'var(--text-3)', fontSize: '0.76rem' }}>({p.age} años{assigned ? ' · ya asignado' : ''})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
