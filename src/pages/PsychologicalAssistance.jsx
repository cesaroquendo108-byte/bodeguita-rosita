import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';

const DEFAULT_PSYCHOLOGISTS = [
  { id: 'psy-1', name: 'Dra. Mercedes Blanco', specialty: 'Psicología Clínica / Duelo y Trauma', phone: '+58 412-555-0108', schedule: 'Lunes a Viernes 8:00 AM - 5:00 PM (Consultorio 1)', email: 'mblanco.psy@gmail.com' },
  { id: 'psy-2', name: 'Dr. Carlos Mendoza', specialty: 'Primeros Auxilios Psicológicos (PAP)', phone: '+58 424-555-0219', schedule: 'Sábados y Domingos (Atención Telefónica/Emergencias)', email: 'cmendoza.pap@outlook.com' }
];

export default function PsychologicalAssistance() {
  const { psyRequests, addPsyRequest, updatePsyRequest, deletePsyRequest, people, role } = useArocha();
  const [psychologists, setPsychologists] = useState(() => {
    const cached = localStorage.getItem('arocha2_psychologists');
    return cached ? JSON.parse(cached) : DEFAULT_PSYCHOLOGISTS;
  });

  // State for request form
  const [personId, setPersonId] = useState('');
  const [urgency, setUrgency] = useState('Seguimiento');
  const [psyId, setPsyId] = useState(psychologists[0]?.id || '');
  const [notes, setNotes] = useState('');

  // State for psychologist form
  const [showPsyForm, setShowPsyForm] = useState(false);
  const [psyName, setPsyName] = useState('');
  const [psySpec, setPsySpec] = useState('');
  const [psyPhone, setPsyPhone] = useState('');
  const [psySchedule, setPsySchedule] = useState('');

  const savePsychologists = (list) => {
    setPsychologists(list);
    localStorage.setItem('arocha2_psychologists', JSON.stringify(list));
  };

  const handleAddPsy = (e) => {
    e.preventDefault();
    if (!psyName.trim()) return;
    const nuevo = {
      id: `psy-${Date.now()}`,
      name: psyName.trim(),
      specialty: psySpec.trim() || 'Psicólogo General',
      phone: psyPhone.trim() || 'No asignado',
      schedule: psySchedule.trim() || 'Horario flexible',
      email: ''
    };
    const next = [...psychologists, nuevo];
    savePsychologists(next);
    setPsyName(''); setPsySpec(''); setPsyPhone(''); setPsySchedule('');
    setShowPsyForm(false);
  };

  const handleRemovePsy = (id) => {
    if (window.confirm('¿Eliminar a este profesional de la lista de guardia?')) {
      const next = psychologists.filter(p => p.id !== id);
      savePsychologists(next);
    }
  };

  const handleSubmitRequest = (e) => {
    e.preventDefault();
    if (!personId) return;
    const person = people.find(p => p.id === personId);
    const psych = psychologists.find(p => p.id === psyId);
    addPsyRequest({
      personId,
      personName: person ? person.name : 'Desconocido',
      urgency,
      psychologistId: psyId,
      psychologistName: psych ? psych.name : 'Cualquiera',
      notes,
    });
    setPersonId('');
    setNotes('');
  };

  const activePeople = people.filter(p => p.presence !== 'Egresado');

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🧠 Apoyo Emocional Activo</h1>
          <p className="page-sub">
            Atención humana y contención emocional para los damnificados del terremoto.
          </p>
        </div>
      </div>

      <div className="panel" style={{ borderLeft: '4px solid var(--accent)' }}>
        <h3 className="panel-title">❤️ Contención Emocional en Tiempos de Crisis</h3>
        <p style={{ fontSize: '0.88rem', lineHeight: '1.45', color: 'var(--text-2)', margin: 0 }}>
          Perder un hogar y la estabilidad por un desastre natural causa un impacto emocional severo. 
          Este módulo nos ayuda a canalizar solicitudes de asistencia de manera respetuosa y confidencial, 
          registrando las necesidades individuales y asignando psicólogos voluntarios para acompañamiento.
        </p>
      </div>

      <div className="panel-grid">
        {/* Formulario de solicitud de apoyo */}
        <div className="panel">
          <h3 className="panel-title">📝 Registrar Solicitud de Atención</h3>
          <form onSubmit={handleSubmitRequest} style={{ marginTop: 12 }}>
            <div className="field">
              <label>Persona damnificada</label>
              <select value={personId} onChange={(e) => setPersonId(e.target.value)} required>
                <option value="">-- Selecciona damnificado --</option>
                {activePeople.map((p, index) => (
                  // key compuesta: el dataset historico puede traer ids de persona repetidos
                  // (ver seed_censo.js); el indice garantiza unicidad y evita el warning de React.
                  <option key={`${p.id}-${index}`} value={p.id}>{p.name} ({p.age} años) - Cód: {p.id.slice(-4)}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Nivel de Urgencia</label>
              <select value={urgency} onChange={(e) => setUrgency(e.target.value)}>
                <option value="Crisis Aguda">🚨 Crisis Aguda (Contención Inmediata)</option>
                <option value="Duelo / Trauma">💔 Duelo y Trauma</option>
                <option value="Seguimiento">💬 Seguimiento Rutinario</option>
                <option value="Preventivo">🌱 Preventivo / Taller Grupal</option>
              </select>
            </div>

            <div className="field">
              <label>Profesional Asignado (Guardia)</label>
              <select value={psyId} onChange={(e) => setPsyId(e.target.value)}>
                <option value="">Sin asignar (Primer disponible)</option>
                {psychologists.map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({p.specialty.split('/')[0]})</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Observaciones o Síntomas</label>
              <textarea 
                value={notes} 
                onChange={(e) => setNotes(e.target.value)} 
                placeholder="Ej: Muestra altos niveles de ansiedad, insomnio repetitivo o llanto frecuente tras la pérdida de su vivienda."
                rows={3}
                style={{ width: '100%', background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '8px 12px' }}
              />
            </div>

            <button type="submit" className="btn-primary" style={{ marginTop: 10, width: '100%' }}>
              💾 Guardar Solicitud de Apoyo
            </button>
          </form>
        </div>

        {/* Psicólogos de Guardia */}
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 className="panel-title" style={{ margin: 0 }}>👥 Profesionales de Guardia</h3>
            {role !== 'regular' && (
              <button className="btn-ghost btn-sm" onClick={() => setShowPsyForm(!showPsyForm)}>
                {showPsyForm ? '✕ Cerrar' : '+ Registrar Psicólogo'}
              </button>
            )}
          </div>

          {showPsyForm && (
            <form onSubmit={handleAddPsy} style={{ marginBottom: 16, borderBottom: '1px dashed var(--border)', paddingBottom: 16 }}>
              <div className="field">
                <label>Nombre Completo</label>
                <input value={psyName} onChange={(e) => setPsyName(e.target.value)} placeholder="Ej: Dr. Alejandro López" required />
              </div>
              <div className="field">
                <label>Especialidad / Enfoque</label>
                <input value={psySpec} onChange={(e) => setPsySpec(e.target.value)} placeholder="Ej: Psicología Infantil / Duelo" />
              </div>
              <div className="field">
                <label>Teléfono de Contacto</label>
                <input value={psyPhone} onChange={(e) => setPsyPhone(e.target.value)} placeholder="Ej: +58 412-111-2233" />
              </div>
              <div className="field">
                <label>Horario o Disponibilidad</label>
                <input value={psySchedule} onChange={(e) => setPsySchedule(e.target.value)} placeholder="Ej: Lunes y Miércoles tardes" />
              </div>
              <button type="submit" className="btn-primary btn-sm" style={{ width: '100%', marginTop: 8 }}>Agregar Profesional</button>
            </form>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {psychologists.map(p => (
              <div key={p.id} className="stat-card" style={{ cursor: 'default', background: 'var(--medium-bg)', border: '1px solid var(--border)', textAlign: 'left', padding: '12px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                  <b style={{ color: 'var(--accent)', fontSize: '0.94rem' }}>🗣️ {p.name}</b>
                  {role !== 'regular' && psychologists.length > 1 && (
                    <button className="btn-ghost btn-sm" style={{ padding: '2px 6px', color: 'var(--critical)', minHeight: 'auto' }} onClick={() => handleRemovePsy(p.id)}>✕</button>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginTop: 4 }}><b>Especialidad:</b> {p.specialty}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginTop: 2 }}><b>Horario:</b> {p.schedule}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--info)', marginTop: 4 }}>📞 {p.phone}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Historial de Atención Psicológica */}
      <div className="panel">
        <h3 className="panel-title">📋 Solicitudes y Registros de Asistencia ({psyRequests.length})</h3>
        {psyRequests.length === 0 ? (
          <p className="empty-state">No se han registrado solicitudes de apoyo psicológico.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Damnificado</th>
                  <th>Fecha</th>
                  <th>Urgencia</th>
                  <th>Especialista</th>
                  <th>Notas / Síntomas</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {psyRequests.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.personName}</td>
                    <td>{r.date}</td>
                    <td>
                      <span className={`badge ${
                        r.urgency === 'Crisis Aguda' ? 'critico' :
                        r.urgency === 'Duelo / Trauma' ? 'pendiente' :
                        r.urgency === 'Seguimiento' ? 'encamino' : 'adquirido'
                      }`}>
                        {r.urgency}
                      </span>
                    </td>
                    <td>{r.psychologistName}</td>
                    <td style={{ maxWidth: 280, whiteSpace: 'normal', fontSize: '0.8rem', color: 'var(--text-2)' }}>
                      {r.notes || '—'}
                    </td>
                    <td>
                      <select 
                        value={r.status} 
                        onChange={(e) => updatePsyRequest(r.id, { status: e.target.value })}
                        style={{ padding: '4px 8px', fontSize: '0.78rem', width: 'auto', background: 'var(--bg)', color: 'var(--text-1)', border: '1px solid var(--border)' }}
                      >
                        <option value="Pendiente">⏳ Pendiente</option>
                        <option value="En proceso">🗣️ En proceso</option>
                        <option value="Atendido">✅ Atendido</option>
                      </select>
                    </td>
                    <td>
                      <button 
                        className="btn-ghost" 
                        style={{ color: 'var(--critical)', padding: '2px 8px', minHeight: 'auto' }}
                        onClick={() => { if (window.confirm('¿Eliminar este registro de asistencia?')) deletePsyRequest(r.id); }}
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
