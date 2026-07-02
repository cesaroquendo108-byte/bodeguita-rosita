import { useArocha } from '../context/ArochaContext';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tablero', ico: '📊' },
  { id: 'census', label: 'Censo', ico: '🧑‍🤝‍🧑' },
  { id: 'wallet', label: 'Billetera', ico: '💰' },
  { id: 'requirements', label: 'Requerim.', ico: '📋' },
  { id: 'inventory', label: 'Inventario', ico: '📦' },
  { id: 'planner', label: 'Alimentos', ico: '🍽️' },
  { id: 'activities', label: 'Recreación', ico: '🎨' },
];

export default function Sidebar() {
  const { view, navigate, user, logout, role } = useArocha();
  const roleLabel = { admin: '👑 Administrador', collaborator: '✏️ Colaborador', regular: '👁️ Regular' }[role];

  const filteredNavItems = role === 'admin'
    ? [...NAV_ITEMS, { id: 'roles', label: 'Personal', ico: '🔑' }]
    : NAV_ITEMS;

  return (
    <>
      <aside className="sidebar">
        <div className="side-brand">
          <span className="logo">A</span>
          <div>
            <div className="name">Arocha</div>
            <div className="sub">Control de refugio</div>
          </div>
        </div>
        <nav className="side-nav">
          {filteredNavItems.map((item) => (
            <button
              key={item.id}
              className={`side-link ${view === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <span className="ico">{item.ico}</span> {item.id === 'requirements' ? 'Requerimientos' : item.label}
            </button>
          ))}
        </nav>
        <div className="side-footer">
          <div className="side-user">
            <span className="avatar">
              {user?.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : '👤'}
            </span>
            <div className="who">
              <b>{user?.displayName || 'Usuario'}</b>
              <span>{roleLabel}</span>
            </div>
          </div>
          <button className="btn-logout" onClick={logout}>Cerrar sesión</button>
        </div>
      </aside>

      <div className="bottom-nav">
        {filteredNavItems.map((item) => (
          <button
            key={item.id}
            className={view === item.id ? 'active' : ''}
            onClick={() => navigate(item.id)}
          >
            <span className="ico">{item.ico}</span>{item.label}
          </button>
        ))}
      </div>
    </>
  );
}
