import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';

export default function Habitability() {
  const { habitability: h, updateHabitability, updateBathroom, addBathroom, deleteBathroom, gasDaysLeft, demographics, can, findDuplicateRequirement, addRequirement } = useArocha();
  const [newBathName, setNewBathName] = useState('');
  const editable = can('edit');

  const requestCistern = () => {
    if (findDuplicateRequirement('Camión cisterna (agua no potable)')) return;
    addRequirement({ item: 'Camión cisterna (agua no potable)', qty: 1, cost: 40, urgency: 'Crítico', parish: 'Petare', status: 'Pendiente' });
  };
  const requestGas = () => {
    if (findDuplicateRequirement('Recarga de bombonas de gas 18kg')) return;
    addRequirement({ item: 'Recarga de bombonas de gas 18kg', qty: Number(h.gasEmpty) || 1, cost: (Number(h.gasEmpty) || 1) * 5, urgency: 'Crítico', parish: 'Petare', status: 'Pendiente' });
  };

  const waterColor = h.waterTankPct <= 25 ? 'var(--critical)' : h.waterTankPct <= 50 ? 'var(--medium)' : 'var(--low)';

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🏫 Habitabilidad del Colegio</h1>
          <p className="page-sub">Agua, gas, energía y estado sanitario para {demographics.presentCount} personas presentes.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="ico">🚰</span>
          <div className="num" style={{ color: waterColor }}>{h.waterTankPct}%</div>
          <div className="lbl">Tanque de agua (no potable)</div>
          {editable && (
            <input type="range" min="0" max="100" value={h.waterTankPct}
              onChange={(e) => updateHabitability({ waterTankPct: Number(e.target.value) })}
              style={{ width: '100%', marginTop: 8, accentColor: 'var(--accent)' }} />
          )}
          {h.waterTankPct <= 30 && can('req.add') && (
            <button className="btn-sm btn-delete" style={{ marginTop: 8 }} onClick={requestCistern}>🚛 Solicitar cisterna</button>
          )}
        </div>
        <div className="stat-card">
          <span className="ico">🔥</span>
          <div className="num" style={{ color: gasDaysLeft <= 3 ? 'var(--critical)' : 'var(--accent)' }}>{gasDaysLeft} días</div>
          <div className="lbl">Gas para cocinar</div>
          <div className="extra">
            {editable ? (
              <span style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-start', marginTop: 6, flexWrap: 'wrap' }}>
                Llenas <input type="number" inputMode="numeric" min="0" value={h.gasFull} onChange={(e) => updateHabitability({ gasFull: Number(e.target.value) })} style={{ width: 58, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '5px 8px' }} />
                Vacías <input type="number" inputMode="numeric" min="0" value={h.gasEmpty} onChange={(e) => updateHabitability({ gasEmpty: Number(e.target.value) })} style={{ width: 58, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '5px 8px' }} />
              </span>
            ) : `${h.gasFull} llenas · ${h.gasEmpty} vacías`}
          </div>
          {gasDaysLeft <= 4 && can('req.add') && (
            <button className="btn-sm btn-delete" style={{ marginTop: 8 }} onClick={requestGas}>🔥 Requerir recarga ({h.gasEmpty})</button>
          )}
        </div>
        <div className="stat-card">
          <span className="ico">💡</span>
          <div className="num">{demographics.presentCount}</div>
          <div className="lbl">Personas presentes hoy</div>
          <div className="extra">1 bombona 18kg ≈ {h.gasDaysPerTank} días / 30 personas</div>
        </div>
      </div>

      <div className="panel">
        <h3 className="panel-title">🚻 Baños y duchas</h3>
        {(h.bathrooms || []).map((b) => (
          <div className={`verify-row ${b.status === 'Operativo' ? 'ok' : 'fail'}`} key={b.id} style={{ flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="name">{b.name}</span>
            {b.note && <span className="detail">{b.note}</span>}
            {editable ? (
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
                <select className="select" value={b.status} onChange={(e) => updateBathroom(b.id, { status: e.target.value })}>
                  <option>Operativo</option>
                  <option>Dañado</option>
                  <option>En reparación</option>
                </select>
                <input placeholder="nota (ej: fuga)" defaultValue={b.note} onBlur={(e) => updateBathroom(b.id, { note: e.target.value })}
                  style={{ background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '6px 10px', width: 150 }} />
                <button className="btn-ghost" style={{ color: 'var(--critical)', padding: '0 8px', minWidth: 32, minHeight: 36, display: 'grid', placeItems: 'center' }} onClick={() => deleteBathroom(b.id)}>🗑️</button>
              </span>
            ) : (
              <span className={`badge ${b.status === 'Operativo' ? 'adquirido' : 'critico'}`} style={{ marginLeft: 'auto' }}>{b.status}</span>
            )}
          </div>
        ))}

        {editable && (
          <form onSubmit={(e) => { e.preventDefault(); if (newBathName.trim()) { addBathroom(newBathName.trim()); setNewBathName(''); } }}
            style={{ display: 'flex', gap: 8, marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <input 
              value={newBathName} 
              onChange={(e) => setNewBathName(e.target.value)} 
              placeholder="Ej: Ducha 3 / Baño del personal" 
              style={{ flex: 1, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '8px 12px' }}
              required
            />
            <button type="submit" className="btn-primary btn-sm">➕ Añadir Baño/Ducha</button>
          </form>
        )}
      </div>
    </>
  );
}
