import { useArocha } from '../context/ArochaContext';
import { sectionOf, REGULAR_SECTIONS } from '../nav';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tablero', ico: '📊' },
  { id: 'personas', label: 'Personas', ico: '🧑‍🤝‍🧑', full: 'Personas Protegidas' },
  { id: 'recursos', label: 'Recursos', ico: '📦', full: 'Recursos y Bienes' },
  { id: 'cocina', label: 'Cocina', ico: '🍲', full: 'Cocina y Alimentación' },
  { id: 'finanzas', label: 'Finanzas', ico: '💰', full: 'Finanzas y Auditoría' },
  { id: 'operacion', label: 'Operación', ico: '🏫', full: 'Operación del Refugio' },
  { id: 'bienestar', label: 'Bienestar', ico: '🤝', full: 'Bienestar y Atención' },
];

export default function Sidebar() {
  const { view, navigate, user, logout, role, canManageRoles, canSeeSection, connected, online, syncState, syncMessage } = useArocha();
  const roleLabel = { admin: '👑 Administrador', collaborator: '✏️ Colaborador', regular: '👁️ Regular' }[role];
  let items = canManageRoles ? [...NAV_ITEMS, { id: 'personal', label: 'Personal', ico: '🔑', full: 'Personal y Roles' }] : NAV_ITEMS;
  if (role === 'regular') {
    items = items.filter((item) => REGULAR_SECTIONS.includes(item.id));
  }
  // Config del backoffice: ocultar secciones deshabilitadas o de acceso restringido
  items = items.filter((item) => canSeeSection(item.id));
  const activeSection = sectionOf(view);

  const getFullLabel = (item) => item.full || item.label;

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
            <button key={item.id} className={`side-link ${activeSection === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}>
              <span className="ico">{item.ico}</span> {getFullLabel(item)}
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
          <button key={item.id} className={activeSection === item.id ? 'active' : ''} onClick={() => navigate(item.id)}>
            <span className="ico">{item.ico}</span>{item.label}
          </button>
        ))}
        <button onClick={logout} style={{ color: 'var(--critical)' }}>
          <span className="ico">🚪</span>Salir
        </button>
      </div>
    </>
  );
}
