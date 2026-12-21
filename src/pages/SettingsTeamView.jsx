import { useCallback, useEffect, useState } from 'react';
import {
  Settings,
  RefreshCw,
  Download,
  Upload,
  Users,
  Check,
  AlertTriangle,
  Trash2,
  RotateCcw,
  Plus,
  X,
  Smartphone,
  Lock,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { can, ACTIONS } from '../lib/permissions.js';
import { currentCaracasDate, formatBs, parseVeNumber } from '../lib/rates.js';

const ROLE_LABELS = {
  admin: 'Administrador',
  collaborator: 'Colaborador (Caja/Inv)',
  regular: 'Solo lectura / Sin acceso',
};

export default function SettingsTeamView() {
  const {
    user,
    isDemo,
    role,
    settings = {},
    rateMode,
    setRateMode,
    updateSettings,
    refreshBcvRate,
    exportBackupJson,
    importBackupJson,
    resetCatalogToSeed,
    listRoles,
    listUsers,
    setRole,
    removeRole,
  } = useStore();

  const canManageSettings = can(role, ACTIONS.SETTINGS_MANAGE, { isDemo });

  const [businessName, setBusinessName] = useState(settings.businessName || 'Bodeguita Rosita');
  const [rif, setRif] = useState(settings.rif || '');
  const [phone, setPhone] = useState(settings.phone || '');
  const [address, setAddress] = useState(settings.address || '');
  const [whatsappFooter, setWhatsappFooter] = useState(settings.whatsappFooter || '');
  const [rateBcv, setRateBcv] = useState(String(settings.rateBcv || 947.4028));
  const [rateParalelo, setRateParalelo] = useState(String(settings.rateParalelo || 1097.76));
  const [defaultRateMode, setDefaultRateMode] = useState(settings.defaultRateMode || rateMode || 'bcv');
  const [pagoMovilAccounts, setPagoMovilAccounts] = useState(() =>
    Array.isArray(settings.pagoMovilAccounts) ? settings.pagoMovilAccounts : [],
  );

  const [refreshingRate, setRefreshingRate] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingPagoMovil, setSavingPagoMovil] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Team management
  const [teamUsers, setTeamUsers] = useState([]);
  const [teamRoles, setTeamRoles] = useState([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [newRoleEmail, setNewRoleEmail] = useState('');
  const [newRoleValue, setNewRoleValue] = useState('collaborator');
  const [savingRole, setSavingRole] = useState(false);

  // Sync local inputs when remote settings update
  useEffect(() => {
    setBusinessName(settings.businessName || 'Bodeguita Rosita');
    setRif(settings.rif || '');
    setPhone(settings.phone || '');
    setAddress(settings.address || '');
    setWhatsappFooter(settings.whatsappFooter || '');
    setRateBcv(String(settings.rateBcv ?? 947.4028));
    setRateParalelo(String(settings.rateParalelo ?? 1097.76));
    setDefaultRateMode(settings.defaultRateMode || 'bcv');
    setPagoMovilAccounts(
      Array.isArray(settings.pagoMovilAccounts) ? settings.pagoMovilAccounts : [],
    );
  }, [settings]);

  const loadTeam = useCallback(async () => {
    if (isDemo) return;
    setLoadingTeam(true);
    try {
      const [usersRes, rolesRes] = await Promise.all([listUsers(), listRoles()]);
      setTeamUsers(Array.isArray(usersRes) ? usersRes : []);
      setTeamRoles(Array.isArray(rolesRes) ? rolesRes : []);
    } finally {
      setLoadingTeam(false);
    }
  }, [isDemo, listUsers, listRoles]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!canManageSettings) return;
    setErrorMsg('');
    setStatusMsg('');

    const bcvNum = parseVeNumber(rateBcv, 0);
    const parNum = parseVeNumber(rateParalelo, 0);
    if (!Number.isFinite(bcvNum) || bcvNum <= 0 || !Number.isFinite(parNum) || parNum <= 0) {
      setErrorMsg('Las tasas BCV y Paralelo deben ser mayores a cero.');
      return;
    }

    const cleanAccounts = pagoMovilAccounts
      .map((a, idx) => ({
        id: a.id || `pm_${idx + 1}`,
        label: String(a.label || `Cuenta ${idx + 1}`).trim(),
        bank: String(a.bank || '').trim(),
        phone: String(a.phone || '').trim(),
        cedula: String(a.cedula || '').trim(),
        active: a.active !== false,
      }))
      .filter((a) => a.label || a.phone || a.cedula || a.bank);
    const primaryPm = cleanAccounts.find((a) => a.active) || cleanAccounts[0] || {};

    setSavingSettings(true);
    try {
      await updateSettings({
        businessName: businessName.trim() || 'Bodeguita Rosita',
        rif: rif.trim(),
        phone: phone.trim(),
        address: address.trim(),
        whatsappFooter: whatsappFooter.trim(),
        rateBcv: bcvNum,
        rateParalelo: parNum,
        defaultRateMode,
        pagoMovilAccounts: cleanAccounts,
        pagoMovilBanco: primaryPm.bank || '',
        pagoMovilTelefono: primaryPm.phone || '',
        pagoMovilCedula: primaryPm.cedula || '',
      });
      if (setRateMode) setRateMode(defaultRateMode);
      setStatusMsg('Configuracion y tasas guardadas.');
    } catch (err) {
      setErrorMsg(String(err?.message || 'Error guardando configuracion.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePagoMovil = async (e) => {
    e.preventDefault();
    if (!canManageSettings) return;
    setErrorMsg('');
    setStatusMsg('');
    setSavingPagoMovil(true);
    try {
      const cleanAccounts = pagoMovilAccounts
        .map((a, idx) => ({
          id: a.id || `pm_${idx + 1}`,
          label: String(a.label || `Cuenta ${idx + 1}`).trim(),
          bank: String(a.bank || '').trim(),
          phone: String(a.phone || '').trim(),
          cedula: String(a.cedula || '').trim(),
          active: a.active !== false,
        }))
        .filter((a) => a.label || a.phone || a.cedula || a.bank);
      const primaryPm = cleanAccounts.find((a) => a.active) || cleanAccounts[0] || {};
      await updateSettings({
        pagoMovilAccounts: cleanAccounts,
        pagoMovilBanco: primaryPm.bank || '',
        pagoMovilTelefono: primaryPm.phone || '',
        pagoMovilCedula: primaryPm.cedula || '',
      });
      setStatusMsg('Cuentas de Pago Movil guardadas.');
    } catch (err) {
      setErrorMsg(String(err?.message || 'Error guardando cuentas de Pago Movil.'));
    } finally {
      setSavingPagoMovil(false);
    }
  };

  const handleUpdatePmField = (idx, field, val) => {
    if (!canManageSettings) return;
    setPagoMovilAccounts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)),
    );
  };

  const handleAddPmAccount = () => {
    if (!canManageSettings) return;
    setPagoMovilAccounts((prev) => [
      ...prev,
      {
        id: `pm_${Date.now()}`,
        label: `Cuenta ${prev.length + 1}`,
        bank: 'BDV',
        phone: '',
        cedula: '',
        active: true,
      },
    ]);
  };

  const handleRemovePmAccount = (idx) => {
    if (!canManageSettings) return;
    setPagoMovilAccounts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRefreshBcv = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setRefreshingRate(true);
    try {
      const res = await refreshBcvRate();
      if (res?.rateBcv) setRateBcv(String(res.rateBcv));
      if (res?.rateParalelo) setRateParalelo(String(res.rateParalelo));
      setStatusMsg(
        `Tasas actualizadas: BCV ${formatBs(Number(res?.rateBcv || 0))} · Paralelo ${formatBs(Number(res?.rateParalelo || 0))}`,
      );
    } catch (err) {
      setErrorMsg(String(err?.message || 'No se pudo consultar la tasa BCV en linea.'));
    } finally {
      setRefreshingRate(false);
    }
  };

  const handleAssignRole = async (email, targetRole) => {
    setErrorMsg('');
    setStatusMsg('');
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return;
    setSavingRole(true);
    try {
      await setRole(clean, targetRole);
      setStatusMsg(`Rol "${ROLE_LABELS[targetRole] || targetRole}" asignado a ${clean}.`);
      setNewRoleEmail('');
      await loadTeam();
    } catch (err) {
      setErrorMsg(String(err?.message || 'No se pudo asignar el rol.'));
    } finally {
      setSavingRole(false);
    }
  };

  const handleRevokeRole = async (email) => {
    if (!window.confirm(`Revocar acceso de equipo a ${email}?`)) return;
    setErrorMsg('');
    setStatusMsg('');
    setSavingRole(true);
    try {
      await removeRole(email);
      setStatusMsg(`Rol revocado para ${email}.`);
      await loadTeam();
    } catch (err) {
      setErrorMsg(String(err?.message || 'No se pudo revocar el rol.'));
    } finally {
      setSavingRole(false);
    }
  };

  const handleDownloadBackup = () => {
    setErrorMsg('');
    const snapshot = exportBackupJson();
    const json = JSON.stringify(snapshot, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bodeguita-rosita-respaldo-${currentCaracasDate()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMsg('Archivo de respaldo JSON descargado.');
  };

  const handleImportBackup = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!canManageSettings || !file) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = importBackupJson(parsed);
      setStatusMsg(
        `Respaldo importado: ${res?.counts?.products ?? 0} productos, ${res?.counts?.sales ?? 0} ventas, ${res?.counts?.customers ?? 0} clientes.`,
      );
    } catch (err) {
      setErrorMsg(String(err?.message || 'Archivo JSON invalido o incompatible.'));
    }
  };

  const handleResetSeed = () => {
    if (!canManageSettings) return;
    const confirmation = window.prompt(
      'Atencion: se reemplazara la lista actual de productos y precios por el catalogo inicial. Escribe RESTABLECER en mayusculas para confirmar:',
    );
    if (confirmation === null) return;
    if (String(confirmation).trim() !== 'RESTABLECER') {
      setErrorMsg('Confirmacion cancelada: debes escribir RESTABLECER exactamente.');
      return;
    }
    setErrorMsg('');
    resetCatalogToSeed();
    setStatusMsg('Catalogo restablecido a los productos iniciales.');
  };

  // Merge users & roles for clean table view
  const mergedTeam = (() => {
    const byEmail = new Map();
    for (const u of teamUsers) {
      const em = String(u.email || '').toLowerCase();
      if (!em) continue;
      byEmail.set(em, { email: em, name: u.name || '', created: u.created || '', role: 'regular' });
    }
    for (const r of teamRoles) {
      const em = String(r.email || '').toLowerCase();
      if (!em) continue;
      const existing = byEmail.get(em) || { email: em, name: '', created: '' };
      byEmail.set(em, { ...existing, role: r.role || 'regular' });
    }
    return Array.from(byEmail.values()).sort((a, b) => a.email.localeCompare(b.email));
  })();

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Ajustes, Tasas y Equipo</h1>
          <p className="page-subtitle">
            Datos del negocio, tasas de cambio USD/Bs, respaldo JSON y control de acceso
          </p>
        </div>
      </div>

      {!canManageSettings && (
        <div className="alert alert-warning">
          <div className="alert-content">
            <Lock size={16} />
            <span>
              Modo colaborador: puedes actualizar la tasa BCV del dia y descargar respaldos, pero la
              configuracion del negocio, cuentas de Pago Movil, importacion de respaldos y
              restablecimiento de catalogo estan reservados a administradores.
            </span>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="alert alert-success">
          <div className="alert-content">
            <Check size={16} />
            <span>{statusMsg}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setStatusMsg('')}>
            <X size={14} />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="alert alert-danger">
          <div className="alert-content">
            <AlertTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
        </div>
      )}

      {/* Business & Exchange Rates */}
      <form onSubmit={handleSaveSettings} className="card card-pad stack-md">
        <div className="row-between">
          <h2 className="card-title" style={{ margin: 0 }}>
            <Settings size={17} color="var(--accent)" />
            <span>Negocio y Tasas de Cambio</span>
          </h2>
          <button
            type="button"
            className="btn btn-soft-accent btn-sm"
            onClick={handleRefreshBcv}
            disabled={refreshingRate}
          >
            <RefreshCw size={14} className={refreshingRate ? 'spin' : ''} />
            <span>{refreshingRate ? 'Consultando...' : 'Actualizar tasa BCV'}</span>
          </button>
        </div>

        <div className="form-grid-2">
          <div>
            <label className="field-label">Nombre del negocio</label>
            <input
              type="text"
              className="input"
              value={businessName}
              disabled={!canManageSettings}
              onChange={(e) => setBusinessName(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">RIF</label>
            <input
              type="text"
              className="input mono"
              placeholder="Ej. J-12345678-9"
              value={rif}
              disabled={!canManageSettings}
              onChange={(e) => setRif(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div>
            <label className="field-label">Telefono de contacto</label>
            <input
              type="tel"
              className="input mono"
              placeholder="Ej. 0414-0000000"
              value={phone}
              disabled={!canManageSettings}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Direccion</label>
            <input
              type="text"
              className="input"
              placeholder="Opcional para notas de entrega"
              value={address}
              disabled={!canManageSettings}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="field-label">Pie de recibo / mensaje WhatsApp</label>
          <input
            type="text"
            className="input"
            value={whatsappFooter}
            disabled={!canManageSettings}
            onChange={(e) => setWhatsappFooter(e.target.value)}
          />
        </div>

        <div className="form-grid-3">
          <div>
            <label className="field-label">Tasa BCV (Bs/$)</label>
            <input
              type="text"
              inputMode="decimal"
              className="input mono"
              value={rateBcv}
              disabled={!canManageSettings}
              onChange={(e) => setRateBcv(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Tasa Paralelo / USDT (Bs/$)</label>
            <input
              type="text"
              inputMode="decimal"
              className="input mono"
              value={rateParalelo}
              disabled={!canManageSettings}
              onChange={(e) => setRateParalelo(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Tasa predeterminada en caja</label>
            <select
              className="select"
              value={defaultRateMode}
              disabled={!canManageSettings}
              onChange={(e) => setDefaultRateMode(e.target.value)}
            >
              <option value="bcv">BCV Oficial</option>
              <option value="paralelo">Paralelo / USDT</option>
            </select>
          </div>
        </div>

        <div className="row-between">
          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            {settings.rateUpdatedAt
              ? `Ultima referencia de tasa${settings.rateSource ? ` (${settings.rateSource})` : ''}: ${String(settings.rateUpdatedAt).slice(0, 19).replace('T', ' ')}`
              : 'Sin fecha de actualizacion automatica'}
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!canManageSettings || savingSettings}
          >
            {!canManageSettings ? <Lock size={15} /> : <Check size={15} />}
            <span>{savingSettings ? 'Guardando...' : 'Guardar configuracion'}</span>
          </button>
        </div>
      </form>

      {/* Pago Movil Accounts for Receipts and Collections */}
      <form onSubmit={handleSavePagoMovil} className="card card-pad stack-md">
        <div className="row-between">
          <h2 className="card-title" style={{ margin: 0 }}>
            <Smartphone size={17} color="var(--accent)" />
            <span>Cuentas Pago Movil (Mama y Papa)</span>
          </h2>
          <button
            type="button"
            className="btn btn-outline btn-xs"
            disabled={!canManageSettings}
            onClick={handleAddPmAccount}
          >
            <Plus size={13} />
            <span>Agregar cuenta</span>
          </button>
        </div>

        <div className="stack-sm">
          {pagoMovilAccounts.map((acc, idx) => (
            <div
              key={acc.id || idx}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 12,
                backgroundColor: 'var(--surface-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div className="row-between">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={acc.active !== false}
                    disabled={!canManageSettings}
                    onChange={(e) => handleUpdatePmField(idx, 'active', e.target.checked)}
                  />
                  <span>Activa en recibos y caja</span>
                </label>
                {canManageSettings && pagoMovilAccounts.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{ color: 'var(--danger)' }}
                    onClick={() => handleRemovePmAccount(idx)}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>

              <div className="form-grid-2">
                <div>
                  <label className="field-label">Titular / Etiqueta</label>
                  <input
                    type="text"
                    className="input input-sm"
                    placeholder="Ej. Mama / Papa"
                    value={acc.label || ''}
                    disabled={!canManageSettings}
                    onChange={(e) => handleUpdatePmField(idx, 'label', e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">Banco</label>
                  <input
                    type="text"
                    className="input input-sm"
                    placeholder="Ej. BDV"
                    value={acc.bank || ''}
                    disabled={!canManageSettings}
                    onChange={(e) => handleUpdatePmField(idx, 'bank', e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">Telefono</label>
                  <input
                    type="tel"
                    className="input input-sm mono"
                    placeholder="04120000000"
                    value={acc.phone || ''}
                    disabled={!canManageSettings}
                    onChange={(e) => handleUpdatePmField(idx, 'phone', e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">Cedula / RIF</label>
                  <input
                    type="text"
                    className="input input-sm mono"
                    placeholder="11165218"
                    value={acc.cedula || ''}
                    disabled={!canManageSettings}
                    onChange={(e) => handleUpdatePmField(idx, 'cedula', e.target.value)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="row-between">
          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            Las cuentas activas aparecen para copiar en Caja POS y en comprobantes/cobros por WhatsApp.
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!canManageSettings || savingPagoMovil}
          >
            {!canManageSettings ? <Lock size={15} /> : <Check size={15} />}
            <span>{savingPagoMovil ? 'Guardando...' : 'Guardar Pago Movil'}</span>
          </button>
        </div>
      </form>

      {/* Team & Roles (PocketBase) */}
      <div className="card card-pad stack-md">
        <div className="row-between">
          <h2 className="card-title" style={{ margin: 0 }}>
            <Users size={17} color="var(--accent)" />
            <span>Acceso cerrado (PocketBase)</span>
          </h2>
          {!isDemo && (
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={loadTeam}
              disabled={loadingTeam}
            >
              <RefreshCw size={12} className={loadingTeam ? 'spin' : ''} />
              <span>Actualizar lista</span>
            </button>
          )}
        </div>

        {isDemo ? (
          <div className="alert">
            <div className="alert-content">
              <Users size={16} />
              <span>
                Estas en Modo Demo Local. Inicia sesion con una cuenta de administrador en PocketBase
                para gestionar colaboradores y permisos en la nube.
              </span>
            </div>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              Tu sesion: <strong>{user?.email}</strong> · Rol actual:{' '}
              <span className="badge badge-dark">{role}</span>
            </div>

            {role === 'admin' && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  padding: 10,
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                }}
              >
                <input
                  type="email"
                  className="input input-sm"
                  style={{ flex: 1, minWidth: 200 }}
                  placeholder="Correo del colaborador..."
                  value={newRoleEmail}
                  onChange={(e) => setNewRoleEmail(e.target.value)}
                />
                <select
                  className="select input-sm"
                  style={{ width: 'auto', minWidth: 180 }}
                  value={newRoleValue}
                  onChange={(e) => setNewRoleValue(e.target.value)}
                >
                  <option value="collaborator">Colaborador (Caja/Inv)</option>
                  <option value="admin">Administrador</option>
                </select>
                <button
                  type="button"
                  className="btn btn-dark btn-sm"
                  disabled={savingRole || !newRoleEmail.trim()}
                  onClick={() => handleAssignRole(newRoleEmail, newRoleValue)}
                >
                  <Plus size={14} />
                  <span>Asignar rol</span>
                </button>
              </div>
            )}

            {mergedTeam.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                {loadingTeam ? 'Cargando usuarios...' : 'No hay usuarios listados.'}
              </div>
            ) : (
              <div className="table-wrap" style={{ boxShadow: 'none' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Correo</th>
                      <th>Nombre</th>
                      <th>Rol</th>
                      {role === 'admin' && <th style={{ textAlign: 'right' }}>Accion</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {mergedTeam.map((member) => (
                      <tr key={member.email}>
                        <td className="mono" style={{ fontSize: 12.5 }}>
                          {member.email}
                        </td>
                        <td>{member.name || '-'}</td>
                        <td>
                          {role === 'admin' ? (
                            <select
                              className="select input-sm"
                              style={{ width: 'auto', minWidth: 170 }}
                              value={member.role}
                              disabled={savingRole}
                              onChange={(e) => handleAssignRole(member.email, e.target.value)}
                            >
                              <option value="admin">Administrador</option>
                              <option value="collaborator">Colaborador</option>
                              <option value="regular">Regular (sin acceso)</option>
                            </select>
                          ) : (
                            <span className="badge">{ROLE_LABELS[member.role] || member.role}</span>
                          )}
                        </td>
                        {role === 'admin' && (
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-soft-danger btn-xs"
                              disabled={savingRole || member.email === user?.email?.toLowerCase()}
                              onClick={() => handleRevokeRole(member.email)}
                              title="Revocar rol"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Backups & Catalog Seed Reset */}
      <div className={canManageSettings ? 'cards-grid-2' : 'stack-md'}>
        <div className="card card-pad stack-sm">
          <h2 className="card-title" style={{ margin: 0 }}>
            <Download size={17} color="var(--accent)" />
            <span>Respaldo JSON completo</span>
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)' }}>
            {canManageSettings
              ? 'Exporta o restaura productos, ventas, clientes, gastos, movimientos y tasas.'
              : 'Descarga una copia de seguridad local en formato JSON.'}
          </p>
          <div className="row-gap" style={{ marginTop: 6 }}>
            <button type="button" className="btn btn-dark btn-sm" onClick={handleDownloadBackup}>
              <Download size={14} />
              <span>Descargar JSON</span>
            </button>
            {canManageSettings && (
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} />
                <span>Importar JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={handleImportBackup}
                />
              </label>
            )}
          </div>
        </div>

        {canManageSettings && (
          <div className="card card-pad stack-sm">
            <h2 className="card-title" style={{ margin: 0 }}>
              <RotateCcw size={17} color="var(--danger)" />
              <span>Restablecer catalogo inicial</span>
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)' }}>
              Vuelve a cargar el catalogo base con sus fotos y empaques originales (requiere confirmacion escrita).
            </p>
            <div style={{ marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-soft-danger btn-sm"
                onClick={handleResetSeed}
              >
                <RotateCcw size={14} />
                <span>Restablecer catalogo</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
