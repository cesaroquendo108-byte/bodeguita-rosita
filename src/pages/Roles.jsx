import { useState, useEffect, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { ROLES, DEFAULT_ADMINS } from '../data/mockData';
import { listUsers } from '../pocketbase';

export default function Roles() {
  const { rolesList, refreshRoles, assignRole, revokeRole, canManageRoles, connected } = useArocha();
  const [form, setForm] = useState({ email: '', role: 'collaborator' });
  const [msg, setMsg] = useState('');
  const [users, setUsers] = useState([]);
  const [usersError, setUsersError] = useState('');

  useEffect(() => { refreshRoles(); }, [refreshRoles]);
  useEffect(() => {
    let alive = true;
    listUsers()
      .then((u) => { if (alive) { setUsers(u); setUsersError(''); } })
      .catch((e) => { if (alive) setUsersError(e?.message || 'No se pudo leer la lista de cuentas.'); });
    return () => { alive = false; };
  }, [rolesList]);

  // Union de cuentas registradas (users) + roles asignados (admins):
  // asi se ve TODO el que se ha registrado en la app, tenga rol o no.
  const personal = useMemo(() => {
    const roleByEmail = new Map(rolesList.map((r) => [String(r.email).toLowerCase(), r.role]));
    const seen = new Set();
    const rows = users.map((u) => {
      const email = u.email;
      seen.add(email);
      const role = DEFAULT_ADMINS.includes(email) ? 'admin' : (roleByEmail.get(email) || 'regular');
      return { key: u.id, email, name: u.name, created: u.created, role, registered: true, hasAssignment: roleByEmail.has(email) };
    });
    // roles asignados a correos que aun no se registran
    rolesList.forEach((r) => {
      const email = String(r.email).toLowerCase();
      if (!seen.has(email)) rows.push({ key: r.id || email, email, name: '', created: '', role: r.role, registered: false, hasAssignment: true });
    });
    return rows.sort((a, b) => a.email.localeCompare(b.email));
  }, [users, rolesList]);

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
        <h3 className="panel-title">👥 Personal registrado ({personal.length})</h3>
        {usersError && (
          <p style={{ color: 'var(--medium)', fontSize: '0.78rem', marginBottom: 10 }}>
            ⚠ No se pudo leer la lista completa de cuentas ({usersError}); se muestran solo los roles asignados.
          </p>
        )}
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Correo / Cuenta</th><th>Registro</th><th>Rol</th><th /></tr></thead>
            <tbody>
              {personal.length === 0 ? (
                <tr><td colSpan="4" className="empty-state">Sin registros (o sin conexión al servidor).</td></tr>
              ) : personal.map((p) => (
                <tr key={p.key}>
                  <td style={{ fontWeight: 600 }}>
                    {p.email || p.name || '(sin correo visible)'} {DEFAULT_ADMINS.includes(p.email) && '⭐'}
                    {p.name && p.email && <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 400 }}>{p.name}</div>}
                  </td>
                  <td style={{ fontSize: '0.78rem' }}>
                    {p.registered
                      ? <span title={p.created ? `Cuenta creada el ${p.created}` : ''}>✅ Con cuenta{p.created ? ` · ${p.created}` : ''}</span>
                      : <span style={{ color: 'var(--text-3)' }}>⏳ Rol asignado, aún sin registrarse</span>}
                  </td>
                  <td><span className={`badge ${p.role === 'admin' ? 'critico' : p.role === 'collaborator' ? 'alto' : 'bajo'}`} style={{ textTransform: 'none' }}>{ROLES[p.role]?.label || p.role}</span></td>
                  <td>
                    {!p.email ? (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }} title="La cuenta se creó con el correo oculto (típico de Google). Pídele que inicie sesión de nuevo: el sistema lo repara solo.">
                        🔒 correo oculto — que vuelva a iniciar sesión
                      </span>
                    ) : (
                      <>
                        {!DEFAULT_ADMINS.includes(p.email) && p.hasAssignment && (
                          <button className="btn-sm btn-delete" title="Quita el rol asignado (la cuenta vuelve a Regular)" onClick={() => revokeRole(p.email)}>🗑️ Quitar rol</button>
                        )}
                        {!DEFAULT_ADMINS.includes(p.email) && !p.hasAssignment && p.registered && (
                          <button className="btn-sm btn-edit" title="Promover a Colaborador" onClick={() => assignRole(p.email, 'collaborator')}>✏️ Hacer colaborador</button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ color: 'var(--text-3)', fontSize: '0.76rem', marginTop: 10 }}>
          ⭐ = administradores raíz (no se pueden quitar). Aquí aparece <b>toda cuenta registrada en la app</b>; los que no tienen rol asignado entran como Regulares (solo lectura).
        </p>
      </div>
    </>
  );
}
