import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { DAYS, SHIFT_TYPES } from '../data/mockData';

const TYPE_ICONS = { 'Cocina': '🍳', 'Limpieza Baños': '🚻', 'Limpieza Común': '🧹', 'Seguridad': '🛡️' };

export default function Shifts() {
  const { shifts, assignShift, removeFromShift, people, can } = useArocha();
  const [picker, setPicker] = useState(null); // { day, type }
  const canAssign = can('shift.assign');

  const shiftFor = (day, type) => shifts.find((s) => s.day === day && s.type === type);
  const adultsAndTeens = people.filter((p) => p.age >= 14 && p.presence !== 'Egresado');

  const getSkillStatus = (shiftType, person) => {
    const skills = person.skills || 'Sin experiencia técnica';
    
    // 1. Recomendados (Estrella Verde)
    if (shiftType === 'Cocina' && skills === 'Alimentación / Logística') {
      return { status: 'recommended', label: '⭐ Recomendado (Cocina)' };
    }
    if (shiftType === 'Seguridad' && skills === 'Administración / Datos') {
      return { status: 'recommended', label: '⭐ Recomendado (Seguridad)' };
    }
    
    // 2. Desajuste (Skill Mismatch - Alerta Amarilla)
    const isTechnical = ['WASH / Construcción', 'Salud / Cuidados', 'Administración / Datos', 'Alimentación / Logística'].includes(skills);
    
    if (isTechnical) {
      if (shiftType === 'Limpieza Baños' || shiftType === 'Limpieza Común') {
        return { status: 'mismatch', label: `⚠️ Desajuste: Perfil Técnico (${skills.split(' / ')[0]})` };
      }
      if (shiftType === 'Cocina' && skills !== 'Alimentación / Logística') {
        return { status: 'mismatch', label: `⚠️ Desajuste: Perfil Técnico (${skills.split(' / ')[0]})` };
      }
      if (shiftType === 'Seguridad' && skills !== 'Administración / Datos') {
        return { status: 'mismatch', label: `⚠️ Desajuste: Perfil Técnico (${skills.split(' / ')[0]})` };
      }
    }
    
    return { status: 'neutral', label: skills === 'Sin experiencia técnica' ? '' : skills };
  };

  const sortedCandidates = useMemo(() => {
    if (!picker) return [];
    return [...adultsAndTeens].map((p) => ({
      ...p,
      eval: getSkillStatus(picker.type, p)
    })).sort((a, b) => {
      if (a.eval.status === 'recommended' && b.eval.status !== 'recommended') return -1;
      if (a.eval.status !== 'recommended' && b.eval.status === 'recommended') return 1;
      if (a.eval.status === 'mismatch' && b.eval.status !== 'mismatch') return 1;
      if (a.eval.status !== 'mismatch' && b.eval.status === 'mismatch') return -1;
      return 0;
    });
  }, [adultsAndTeens, picker]);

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
                      {(s?.peopleIds || []).map((pid) => {
                        const person = people.find((x) => x.id === pid);
                        const evalStatus = person ? getSkillStatus(type, person) : null;
                        const isMismatch = evalStatus?.status === 'mismatch';
                        const isRec = evalStatus?.status === 'recommended';
                        return (
                          <span key={pid} className="badge" style={{ display: 'inline-flex', gap: 5, alignItems: 'center', margin: '2px 4px 2px 0', textTransform: 'none', background: isMismatch ? 'var(--high-bg)' : isRec ? 'var(--low-bg)' : 'var(--card-2)', color: isMismatch ? 'var(--high)' : isRec ? 'var(--low)' : 'var(--text-1)', borderColor: isMismatch ? 'var(--high-border)' : isRec ? 'var(--low-border)' : 'var(--border)', borderStyle: 'solid', borderWidth: 1, padding: '2px 6px', borderRadius: 6 }} title={evalStatus?.label || ''}>
                            {person?.name || '(desconocido)'}
                            {isMismatch && ' ⚠️'}
                            {isRec && ' ⭐'}
                            {canAssign && <button style={{ background: 'none', color: isMismatch ? 'var(--high)' : 'var(--critical)', fontWeight: 700, marginLeft: 2 }} onClick={() => removeFromShift(day, type, pid)}>✕</button>}
                          </span>
                        );
                      })}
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
            <p style={{ color: 'var(--text-2)', fontSize: '0.84rem', marginBottom: 12 }}>Toca a la persona para asignarla al turno. Se sugieren perfiles calificados.</p>
            {sortedCandidates.length === 0 ? (
              <p className="empty-state">No hay personas de 14+ años en el censo.</p>
            ) : sortedCandidates.map((p) => {
              const assigned = (shiftFor(picker.day, picker.type)?.peopleIds || []).includes(p.id);
              const color = p.eval.status === 'recommended' ? 'var(--low)' : p.eval.status === 'mismatch' ? 'var(--high)' : 'var(--border-strong)';
              return (
                <button key={p.id} className="btn-ghost" disabled={assigned}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', textAlign: 'left', marginBottom: 6, opacity: assigned ? 0.5 : 1, borderColor: color, padding: '8px 12px' }}
                  onClick={() => { assignShift(picker.day, picker.type, p.id); setPicker(null); }}>
                  <div>
                    <b>{p.name}</b> <span style={{ color: 'var(--text-3)', fontSize: '0.76rem' }}>({p.age} años{assigned ? ' · ya asignado' : ''})</span>
                  </div>
                  {p.eval.label && (
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color }}>
                      {p.eval.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
