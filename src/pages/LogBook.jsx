import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { LOG_SEVERITIES } from '../data/mockData';

const SEV_CLASS = { Info: 'adquirido', Alerta: 'alto', Emergencia: 'critico' };

export default function LogBook() {
  const { logbook, addLogEntry, can } = useArocha();
  const [text, setText] = useState('');
  const [severity, setSeverity] = useState('Info');

  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    addLogEntry(text, severity);
    setText('');
    setSeverity('Info');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">📓 Bitácora de Novedades</h1>
          <p className="page-sub">Incidentes, cortes de luz, cisternas, cambios de guardia — todo queda registrado con autor y hora.</p>
        </div>
      </div>

      {can('log.add') && (
        <div className="panel">
          <form onSubmit={submit}>
            <div className="field">
              <label>Nueva novedad</label>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder='Ej: "Llegó el camión cisterna, tanque al 90%"' autoFocus />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {LOG_SEVERITIES.map((s) => (
                <button type="button" key={s} className={`urgency-pill ${severity === s ? 'active' : ''} ${s === 'Info' ? 'baja' : s === 'Alerta' ? 'media' : 'critica'}`} onClick={() => setSeverity(s)}>
                  {s === 'Info' ? '🟢' : s === 'Alerta' ? '🟡' : '🔴'} {s}
                </button>
              ))}
              <button type="submit" className="btn-primary" style={{ marginLeft: 'auto' }}>Publicar</button>
            </div>
          </form>
        </div>
      )}

      <div className="panel">
        <h3 className="panel-title">Feed ({logbook.length})</h3>
        {logbook.length === 0 ? (
          <p className="empty-state">Sin novedades registradas todavía.</p>
        ) : (
          logbook.map((l) => (
            <div className={`verify-row ${l.severity === 'Emergencia' ? 'fail' : l.severity === 'Alerta' ? '' : 'ok'}`} key={l.id}
              style={l.severity === 'Alerta' ? { borderColor: 'var(--medium-border)', background: 'var(--medium-bg)' } : {}}>
              <span className={`badge ${SEV_CLASS[l.severity]}`}>{l.severity}</span>
              <span className="name" style={{ fontWeight: 500 }}>{l.text}</span>
              <span className="detail" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>👤 {l.userEmail} · {l.timestamp}</span>
            </div>
          ))
        )}
      </div>
    </>
  );
}
