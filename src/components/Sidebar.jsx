import { useArocha } from '../context/ArochaContext';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tablero', ico: '📊' },
  { id: 'wallet', label: 'Billetera', ico: '💰' },
  { id: 'requirements', label: 'Requerimientos', ico: '📋' },
  { id: 'inventory', label: 'Inventario', ico: '📦' },
  { id: 'planner', label: 'Alimentos', ico: '🍽️' },
];

export default function Sidebar() {
  const { view, navigate, user, logout } = useArocha();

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
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`side-link ${view === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <span className="ico">{item.ico}</span> {item.label}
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
              <span>{user?.email}</span>
            </div>
          </div>
          <button className="btn-logout" onClick={logout}>Cerrar sesión</button>
        </div>
      </aside>

      <div className="bottom-nav">
        {NAV_ITEMS.map((item) => (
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
