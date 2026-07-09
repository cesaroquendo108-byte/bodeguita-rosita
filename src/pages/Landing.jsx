import '../styles/landing.css';

const APK_URL = '/descargas/Arocha-v1.1-optimizada.apk';
const APK_SIZE = '4.4 MB';
const APK_VERSION = 'v1.1';

const MODULES = [
  { ico: '📊', title: 'Tablero', desc: 'Indicadores vivos del refugio: población, alertas médicas, stock y pendientes del día.' },
  { ico: '🧑‍🤝‍🧑', title: 'Personas Protegidas', desc: 'Censo digno con banderas de protección (menores no acompañados, jefas de hogar), pases de salida de menores y alertas de salud.' },
  { ico: '📦', title: 'Recursos y Bienes', desc: 'Inventario con código de barras, trazabilidad por ente donante y necesidades prioritarias con urgencias.' },
  { ico: '🍲', title: 'Cocina y Alimentación', desc: 'Menú semanal calculado por gramos y comensales, recetario profesional y calculadora de higiene.' },
  { ico: '💰', title: 'Finanzas y Auditoría', desc: 'Billetera en doble moneda (USD/Bs) con tasa BCV automática e informes imprimibles para donantes.' },
  { ico: '🏫', title: 'Operación del Refugio', desc: 'Habitabilidad, guardias rotativas de limpieza y seguridad, bitácora de novedades y préstamo de activos.' },
  { ico: '🤝', title: 'Bienestar y Atención', desc: 'Apoyo emocional con psicólogos de guardia, actividades recreativas y buzón de quejas confidencial.' },
];

const STANDARDS = [
  { num: '3.5 m²', label: 'Espacio vital mínimo por persona', src: 'Manual Esfera (ONU)' },
  { num: '15 L', label: 'Agua por persona al día', src: 'Esfera / OMS' },
  { num: '1 : 20', label: 'Máximo de personas por baño', src: 'Esfera / Japón' },
  { num: '90 días', label: 'Ventana crítica de vigilancia sanitaria', src: 'Estudios post-Tohoku' },
];

const DIFFS = [
  { ico: '⚡', title: 'Funciona sin internet', desc: 'Offline-first: sigue operando durante fallas eléctricas y sincroniza solo al reconectar.' },
  { ico: '🔐', title: 'Privacidad por roles', desc: 'El censo solo lo ven administradores y colaboradores. Los datos de damnificados están protegidos.' },
  { ico: '🏛️', title: 'Trazabilidad total', desc: 'Cada bien del estado, cada donación y cada dólar tienen historial auditable: quién, cuándo y para qué.' },
  { ico: '🧭', title: 'Basado en evidencia', desc: 'Cada regla del sistema sale de estándares reales: Manual Esfera, ACNUR y las directrices de Japón.' },
  { ico: '🗣️', title: 'Autogestión comunitaria', desc: 'Guardias y comités al estilo japonés: el refugio se administra a sí mismo, sin asistencialismo.' },
  { ico: '📱', title: 'App Android + web', desc: 'Instalable en cualquier teléfono o usable desde el navegador. Multi-dispositivo en tiempo real.' },
];

export default function Landing({ onEnter, onPrivacy }) {
  return (
    <div className="ld">
      {/* Barra superior */}
      <header className="ld-topbar">
        <div className="ld-brand">
          <span className="ld-logo">A</span>
          <span className="ld-brand-name">Arocha</span>
        </div>
        <nav className="ld-topnav">
          <a href={APK_URL} download className="ld-btn ld-btn-ghost ld-hide-mobile">📱 Descargar APK</a>
          <button className="ld-btn ld-btn-primary" onClick={onEnter}>Entrar al sistema</button>
        </nav>
      </header>

      {/* Hero */}
      <section className="ld-hero">
        <div className="ld-hero-copy">
          <span className="ld-eyebrow">📍 Refugio J.J. Arocha · Municipio Sucre, Miranda · Venezuela</span>
          <h1>Gestión digna para refugios en emergencia.</h1>
          <p className="ld-hero-sub">
            Arocha organiza el censo, los recursos, la cocina, las finanzas y el bienestar de un refugio
            de damnificados — con estándares humanitarios internacionales y funcionando <b>aun sin internet</b>.
          </p>
          <div className="ld-hero-ctas">
            <a href={APK_URL} download className="ld-btn ld-btn-primary ld-btn-lg">
              📱 Descargar app Android <span className="ld-btn-note">{APK_VERSION} · {APK_SIZE}</span>
            </a>
            <button className="ld-btn ld-btn-ghost ld-btn-lg" onClick={onEnter}>Usar versión web →</button>
          </div>
          <div className="ld-trust">
            <span>✅ Offline-first</span>
            <span>✅ Estándares ONU / Esfera</span>
            <span>✅ Datos protegidos por roles</span>
          </div>
        </div>
        <div className="ld-hero-visual">
          <img src="/img/mockup-arocha.png" alt="Vista de la app Arocha en un teléfono" loading="eager" />
        </div>
      </section>

      {/* Franja de estandares */}
      <section className="ld-standards">
        <h2 className="ld-section-title">Medimos el refugio contra los estándares del mundo</h2>
        <p className="ld-section-sub">
          Los umbrales de la ONU (Manual Esfera), ACNUR y la experiencia japonesa en desastres
          están integrados en el sistema como alertas automáticas.
        </p>
        <div className="ld-standards-grid">
          {STANDARDS.map((s) => (
            <div key={s.label} className="ld-standard-card">
              <div className="ld-standard-num">{s.num}</div>
              <div className="ld-standard-label">{s.label}</div>
              <div className="ld-standard-src">{s.src}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Modulos */}
      <section className="ld-modules">
        <h2 className="ld-section-title">Todo el refugio en un solo sistema</h2>
        <p className="ld-section-sub">Siete módulos que reemplazan cuadernos, chats dispersos y hojas de cálculo.</p>
        <div className="ld-modules-grid">
          {MODULES.map((m) => (
            <div key={m.title} className="ld-module-card">
              <span className="ld-module-ico">{m.ico}</span>
              <h3>{m.title}</h3>
              <p>{m.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Diferenciadores */}
      <section className="ld-diffs">
        <h2 className="ld-section-title">Pensado para la realidad venezolana</h2>
        <div className="ld-diffs-grid">
          {DIFFS.map((d) => (
            <div key={d.title} className="ld-diff-card">
              <span className="ld-diff-ico">{d.ico}</span>
              <div>
                <h3>{d.title}</h3>
                <p>{d.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Escalabilidad */}
      <section className="ld-scale">
        <div className="ld-scale-card">
          <h2>¿Gestionas otro refugio o albergue?</h2>
          <p>
            Arocha nació en el Refugio J.J. Arocha, pero está construido para escalar: cada refugio
            opera con sus propios datos aislados y su propio equipo, sobre la misma plataforma probada
            en campo. Si tu comunidad, alcaldía u ONG necesita ordenar un refugio, escríbenos.
          </p>
          <a
            className="ld-btn ld-btn-invert ld-btn-lg"
            href="mailto:cesaroquendo10@gmail.com?subject=Quiero%20llevar%20Arocha%20a%20mi%20refugio"
          >
            ✉️ Quiero llevar Arocha a mi refugio
          </a>
        </div>
      </section>

      {/* Descarga final */}
      <section className="ld-download" id="descargar">
        <h2 className="ld-section-title">Empieza hoy</h2>
        <div className="ld-download-cards">
          <div className="ld-download-card">
            <span className="ld-download-ico">📱</span>
            <h3>App Android</h3>
            <p>Versión {APK_VERSION} optimizada · {APK_SIZE} · Android 8 o superior.</p>
            <a href={APK_URL} download className="ld-btn ld-btn-primary" style={{ width: '100%' }}>Descargar APK</a>
            <small>Al instalar, permite "orígenes desconocidos" si tu teléfono lo solicita.</small>
          </div>
          <div className="ld-download-card">
            <span className="ld-download-ico">💻</span>
            <h3>Versión web</h3>
            <p>Sin instalar nada: funciona en el navegador del teléfono o la computadora.</p>
            <button className="ld-btn ld-btn-ghost" style={{ width: '100%' }} onClick={onEnter}>Entrar al sistema</button>
            <small>Los usuarios nuevos entran en modo lectura hasta que un administrador les asigne rol.</small>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="ld-footer">
        <div className="ld-footer-links">
          <button onClick={onPrivacy}>Política de Privacidad</button>
          <span>·</span>
          <a href={APK_URL} download>Descargar APK</a>
          <span>·</span>
          <button onClick={onEnter}>Entrar al sistema</button>
        </div>
        <p>© 2026 Arocha · Plataforma de gestión humanitaria de refugios · Hecho con ❤️ en Venezuela</p>
      </footer>
    </div>
  );
}
