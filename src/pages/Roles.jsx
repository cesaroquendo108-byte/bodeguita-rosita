import { useState, useEffect } from 'react';
import { useArocha } from '../context/ArochaContext';
import { ROLES, DEFAULT_ADMINS } from '../data/mockData';

export default function Roles() {
  const { rolesList, refreshRoles, assignRole, revokeRole, canManageRoles, connected } = useArocha();
  const [form, setForm] = useState({ email: '', role: 'collaborator' });
  const [msg, setMsg] = useState('');

  useEffect(() => { refreshRoles(); }, [refreshRoles]);

  if (!canManageRoles) {
    return <div className="panel"><p className="empty-state">🔒 Solo los Administradores gestionan el personal.</p></div>;
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email.trim()) return;
    try {
      await assignRole(form.email, form.role);
      setMsg(`✓ ${form.email} ahora es ${ROLES[form.role].label}`);
      setForm({ email: '', role: 'collaborator' });
      setTimeout(() => setMsg(''), 4000);
    } catch (err) {
      setMsg(`Error: ${err?.message || 'no se pudo guardar (¿sin conexión?)'}`);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🔑 Personal y Roles</h1>
          <p className="page-sub">
            {connected ? 'Roles sincronizados con el servidor del refugio.' : '⚠ Sin conexión al servidor — inicia sesión con tu cuenta real para gestionar roles.'}
          </p>
        </div>
      </div>

      <div className="panel">
        <h3 className="panel-title">Los 3 niveles</h3>
        {Object.entries(ROLES).map(([k, r]) => (
          <div className="verify-row ok" key={k}>
            <span className="name">{k === 'admin' ? '👑' : k === 'collaborator' ? '✏️' : '👁'} {r.label}</span>
            <span className="detail">{r.desc}</span>
          </div>
        ))}
      </div>

      <div className="panel">
        <h3 className="panel-title">➕ Asignar rol por correo</h3>
        {msg && <div className={`badge ${msg.startsWith('Error') ? 'critico' : 'adquirido'}`} style={{ display: 'inline-block', marginBottom: 10, textTransform: 'none', padding: 8 }}>{msg}</div>}
        <form onSubmit={submit} className="form-row" style={{ maxWidth: 620 }}>
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label>Correo del usuario</label>
            <input type="email" inputMode="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="persona@gmail.com" />
          </div>
          <div className="field">
            <label>Rol</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="admin">Administrador</option>
              <option value="collaborator">Colaborador</option>
              <option value="regular">Regular</option>
            </select>
          </div>
          <button type="submit" className="btn-primary" style={{ alignSelf: 'end' }}>Guardar</button>
        </form>
      </div>

      <div className="panel">
        <h3 className="panel-title">👥 Personal registrado</h3>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Correo</th><th>Rol</th><th /></tr></thead>
            <tbody>
              {rolesList.length === 0 ? (
                <tr><td colSpan="3" className="empty-state">Sin registros (o sin conexión al servidor).</td></tr>
              ) : rolesList.map((r) => (
                <tr key={r.id || r.email}>
                  <td style={{ fontWeight: 600 }}>{r.email} {DEFAULT_ADMINS.includes(r.email) && '⭐'}</td>
                  <td><span className={`badge ${r.role === 'admin' ? 'critico' : r.role === 'collaborator' ? 'alto' : 'bajo'}`} style={{ textTransform: 'none' }}>{ROLES[r.role]?.label || r.role}</span></td>
                  <td>
                    {!DEFAULT_ADMINS.includes(r.email) && (
                      <button className="btn-sm btn-delete" onClick={() => revokeRole(r.email)}>🗑️ Quitar</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ color: 'var(--text-3)', fontSize: '0.76rem', marginTop: 10 }}>
          ⭐ = administradores raíz (no se pueden quitar). Los usuarios sin rol asignado son Regulares (solo lectura).
        </p>
      </div>
    </>
  );
}
