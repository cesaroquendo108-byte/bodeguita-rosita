import { useArocha } from '../context/ArochaContext';

export default function Footer() {
  const { navigate } = useArocha();

  return (
    <footer className="app-footer">
      <div className="app-footer-top">
        <div className="app-footer-socials">
          {/* Instagram */}
          <a href="https://instagram.com" target="_blank" rel="noreferrer" title="Instagram">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
              <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
            </svg>
          </a>
          {/* TikTok */}
          <a href="https://tiktok.com" target="_blank" rel="noreferrer" title="TikTok">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"></path>
            </svg>
          </a>
          {/* X (formerly Twitter) */}
          <a href="https://x.com" target="_blank" rel="noreferrer" title="X">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 4l11.733 16h4.267l-11.733 -16z" />
              <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
            </svg>
          </a>
          {/* Telegram */}
          <a href="https://telegram.org" target="_blank" rel="noreferrer" title="Telegram">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 10l-4 4l6 6l4 -16l-18 7l4 2l2 6l3 -4" />
            </svg>
          </a>
        </div>
        <div className="app-footer-links">
          <button onClick={() => navigate('dashboard')}>Tablero</button>
          <span>·</span>
          <button onClick={() => navigate('census')}>Censo</button>
          <span>·</span>
          <button onClick={() => navigate('requirements')}>Necesidades</button>
          <span>·</span>
          <button onClick={() => navigate('privacy')}>Política de Privacidad</button>
          <span>·</span>
          <span>© 2026 Arocha</span>
          <span>·</span>
          <span>Hecho con ❤️ en Venezuela</span>
        </div>
      </div>
      <p className="app-footer-desc">
        Refugio Arocha es una plataforma privada de gestión humanitaria y de coordinación interna. Los datos de censo, inventario y finanzas presentados son confidenciales y regulados bajo la política de privacidad aplicable a damnificados, personal colaborador y entidades de apoyo.
      </p>
    </footer>
  );
}
