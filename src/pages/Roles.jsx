import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { ROLES } from '../data/mockData';

const EMPTY = { email: '', role: 'collaborator' };

export default function Roles() {
  const { adminsList, saveAdminRole, removeAdminRole, user, firebaseReady } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email.trim()) return;
    setError(''); setSuccess(''); setBusy(true);
    try {
      await saveAdminRole(form.email, form.role);
      setSuccess(`Rol de "${form.email}" guardado correctamente.`);
      setForm(EMPTY);
    } catch (err) {
      setError(err.message || 'No se pudo guardar el rol.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (email) => {
    if (email.toLowerCase() === user.email.toLowerCase()) {
      alert('No puedes eliminar tus propios permisos de administrador.');
      return;
    }
    if (!window.confirm(`¿Seguro que deseas eliminar los accesos de "${email}"?`)) return;
    setError(''); setSuccess(''); setBusy(true);
    try {
      await removeAdminRole(email);
      setSuccess(`Accesos de "${email}" eliminados.`);
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el rol.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🔑 Administración de Personal</h1>
          <p className="page-sub">Gestiona quién puede entrar al sistema y qué acciones pueden realizar.</p>
        </div>
      </div>

      {!firebaseReady && (
        <div className="badge pendiente" style={{ display: 'block', marginBottom: 20, padding: 12, textTransform: 'none', letterSpacing: 0, textAlign: 'center' }}>
          ℹ️ <b>Modo Demo:</b> Firebase no está configurado. Los cambios de roles se guardarán localmente en este dispositivo.
        </div>
      )}

      {error && <div className="badge critico" style={{ display: 'block', marginBottom: 14, padding: 10, textTransform: 'none', letterSpacing: 0 }}>{error}</div>}
      {success && <div className="badge adquirido" style={{ display: 'block', marginBottom: 14, padding: 10, textTransform: 'none', letterSpacing: 0 }}>{success}</div>}

      <div className="panel">
        <h3 className="panel-title">➕ Agregar / Modificar Personal</h3>
        <form onSubmit={submit}>
          <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 16, alignItems: 'end' }}>
            <div className="field">
              <label>Correo Electrónico (Gmail)</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="nombre@gmail.com"
                disabled={busy}
              />
            </div>
            <div className="field">
              <label>Rol Asignado</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                disabled={busy}
              >
                {Object.entries(ROLES).map(([key, val]) => (
                  <option key={key} value={key}>{val.label}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn-primary" style={{ height: 42 }} disabled={busy}>
              {busy ? 'Guardando...' : 'Asignar Permisos'}
            </button>
          </div>
        </form>
      </div>

      <div className="panel">
        <h3 className="panel-title">📇 Lista de Personal Autorizado ({adminsList.length})</h3>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Correo Electrónico</th>
                <th>Rol</th>
                <th>Descripción de Acciones</th>
                <th style={{ width: 80 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {adminsList.map((admin) => {
                const isSelf = admin.email.toLowerCase() === user.email.toLowerCase();
                const currentRole = admin.role || 'collaborator';
                const roleData = ROLES[currentRole] || { label: currentRole, desc: 'Sin permisos definidos' };
                return (
                  <tr key={admin.email}>
                    <td style={{ fontWeight: 600 }}>
                      {admin.email} {isSelf && <span style={{ color: 'var(--accent)', fontSize: '0.74rem' }}>(Tú)</span>}
                    </td>
                    <td>
                      <span className={`badge ${currentRole === 'admin' ? 'adquirido' : currentRole === 'collaborator' ? 'encamino' : 'pendiente'}`} style={{ textTransform: 'none' }}>
                        {roleData.label}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}>{roleData.desc}</td>
                    <td>
                      <button
                        className="btn-sm btn-delete"
                        disabled={isSelf || busy}
                        onClick={() => handleDelete(admin.email)}
                        title={isSelf ? 'No puedes eliminarte a ti mismo' : 'Eliminar accesos'}
                        style={{ opacity: isSelf ? 0.3 : 1 }}
                      >
                        🗑️
                      </button>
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
