import { useArocha } from '../context/ArochaContext';

export default function Footer() {
  const { navigate } = useArocha();

  return (
    <footer className="app-footer">
      <div className="app-footer-top">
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
