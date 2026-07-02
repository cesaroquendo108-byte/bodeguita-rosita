import { useApp } from '../context/AppContext';

const PUBLIC_LINKS = [
  { id: 'orgs', label: '¿Dónde ayudar?', ico: '📍' },
  { id: 'needs', label: '¿Con qué ayudar?', ico: '🤝' },
  { id: 'exterior', label: 'Ayudar desde el exterior', ico: '🌎' },
];

export default function Navbar() {
  const { view, navigate, session, logout } = useApp();

  return (
    <>
      <nav className="navbar">
        <div className="container navbar-inner">
          <div className="brand" onClick={() => navigate('home')}>
            <span className="brand-box">📦</span>
            <span>Ayuda en <em>Camino</em></span>
          </div>
          <div className="nav-links">
            {PUBLIC_LINKS.map((l) => (
              <button
                key={l.id}
                className={`nav-link ${view === l.id ? 'active' : ''}`}
                onClick={() => navigate(l.id)}
              >
                {l.label}
              </button>
            ))}
            {session ? (
              <>
                <button className={`nav-link ${view === 'admin' ? 'active' : ''}`} onClick={() => navigate('admin')}>
                  Panel del Refugio
                </button>
                <button className="nav-cta" onClick={logout}>Salir</button>
              </>
            ) : (
              <button className="nav-cta" onClick={() => navigate('login')}>
                Iniciar Sesión / Registrarse
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Barra inferior movil */}
      <div className="bottom-nav">
        <button className={view === 'home' ? 'active' : ''} onClick={() => navigate('home')}>
          <span className="ico">🏠</span>Inicio
        </button>
        <button className={view === 'orgs' ? 'active' : ''} onClick={() => navigate('orgs')}>
          <span className="ico">📍</span>Dónde
        </button>
        <button className={view === 'needs' ? 'active' : ''} onClick={() => navigate('needs')}>
          <span className="ico">🤝</span>Con qué
        </button>
        <button className={view === 'exterior' ? 'active' : ''} onClick={() => navigate('exterior')}>
          <span className="ico">🌎</span>Exterior
        </button>
        {session ? (
          <button className={view === 'admin' ? 'active' : ''} onClick={() => navigate('admin')}>
            <span className="ico">🗂️</span>Refugio
          </button>
        ) : (
          <button className={view === 'login' ? 'active' : ''} onClick={() => navigate('login')}>
            <span className="ico">🔑</span>Acceso
          </button>
        )}
      </div>
    </>
  );
}
