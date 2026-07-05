import { useArocha } from '../context/ArochaContext';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tablero', ico: '📊' },
  { id: 'census', label: 'Censo', ico: '🧑‍🤝‍🧑' },
  { id: 'wallet', label: 'Billetera', ico: '💰' },
  { id: 'requirements', label: 'Requerim.', ico: '📋' },
  { id: 'inventory', label: 'Inventario', ico: '📦' },
  { id: 'fiscalizacion', label: 'Fiscalización', ico: '🏛️' },
  { id: 'planner', label: 'Alimentos', ico: '🍽️' },
  { id: 'habitability', label: 'Colegio', ico: '🏫' },
  { id: 'logbook', label: 'Novedades', ico: '📓' },
  { id: 'shifts', label: 'Guardias', ico: '🗓️' },
  { id: 'psicologia', label: 'Psicología', ico: '🧠' },
  { id: 'activities', label: 'Recreación', ico: '🎨' },
  { id: 'audit', label: 'Auditoría', ico: '🧾' },
];

export default function Sidebar() {
  const { view, navigate, user, logout, role, canManageRoles, connected, online, syncState, syncMessage } = useArocha();
  const roleLabel = { admin: '👑 Administrador', collaborator: '✏️ Colaborador', regular: '👁 Regular' }[role];
  const items = canManageRoles ? [...NAV_ITEMS, { id: 'roles', label: 'Personal', ico: '🔑' }] : NAV_ITEMS;

  let syncLabel = '⚪ Local';
  if (connected) {
    if (!online) syncLabel = `🔴 Sin conexión${syncState.pending ? ` · ${syncState.pending} pend.` : ''}`;
    else if (syncState.status === 'syncing') syncLabel = `🟡 Sincronizando…`;
    else if (syncState.status === 'error') syncLabel = `⚠️ Error de guardado`;
    else syncLabel = '🟢 Sincronizado';
  }

  return (
    <>
      {syncMessage && <div className="sync-toast">{syncMessage}</div>}
      {connected && !online && <div className="sync-toast offline">🔴 Sin conexión — los cambios se guardan y se enviarán al reconectar</div>}
      <aside className="sidebar">
        <div className="side-brand">
          <span className="logo">A</span>
          <div>
            <div className="name">Arocha</div>
            <div className="sub" title={syncState.status === 'error' ? 'Un cambio no se pudo guardar en el servidor (¿base muy grande o sin conexión?). Se reintenta solo.' : ''}>{syncLabel}</div>
          </div>
        </div>
        <nav className="side-nav">
          {items.map((item) => (
            <button key={item.id} className={`side-link ${view === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}>
              <span className="ico">{item.ico}</span> {item.id === 'requirements' ? 'Requerimientos' : item.label}
            </button>
          ))}
        </nav>
        <div className="side-footer">
          <div className="side-user">
            <span className="avatar">👤</span>
            <div className="who">
              <b>{user?.displayName || 'Usuario'}</b>
              <span>{roleLabel}</span>
            </div>
          </div>
          <button className="btn-logout" onClick={logout}>Cerrar sesión</button>
        </div>
      </aside>

      <div className="bottom-nav">
        {items.map((item) => (
          <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => navigate(item.id)}>
            <span className="ico">{item.ico}</span>{item.label}
          </button>
        ))}
      </div>
    </>
  );
}
