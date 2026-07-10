import { useState } from 'react';
import { useArocha } from './context/ArochaContext';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import Census from './pages/Census';
import Recursos from './pages/Recursos';
import Cocina from './pages/Cocina';
import Finanzas from './pages/Finanzas';
import Operacion from './pages/Operacion';
import Bienestar from './pages/Bienestar';
import Roles from './pages/Roles';
import OnboardingTutorial from './components/OnboardingTutorial';
import MobileShell from './components/MobileShell';
import Footer from './components/Footer';
import PrivacyPolicy from './pages/PrivacyPolicy';
import { sectionOf, SECTION_OF, REGULAR_SECTIONS } from './nav';

export default function App() {
  const { user, view, role, canSeeSection } = useArocha();
  // Vista publica (sin sesion): landing -> login -> privacidad
  const [publicView, setPublicView] = useState(() => (window.location.hash === '#/login' ? 'login' : 'landing'));

  if (!user) {
    if (publicView === 'login') return <Login onBack={() => setPublicView('landing')} />;
    if (publicView === 'privacy') {
      return (
        <div style={{ minHeight: '100vh', background: 'var(--bg)', padding: '32px 16px' }}>
          <div style={{ maxWidth: 800, margin: '0 auto 16px' }}>
            <button
              onClick={() => setPublicView('landing')}
              style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600, padding: 0 }}
            >
              ← Volver a la pagina principal
            </button>
          </div>
          <PrivacyPolicy />
        </div>
      );
    }
    return <Landing onEnter={() => setPublicView('login')} onPrivacy={() => setPublicView('privacy')} />;
  }

  const section = sectionOf(view);
  // deep-link: si la vista es una vista antigua (ej. "inventory"), abrir esa pestaña
  const initial = SECTION_OF[view] ? view : undefined;

  const isRegular = role === 'regular';
  let activeSection = isRegular && !REGULAR_SECTIONS.includes(section) && section !== 'privacy' ? 'personas' : section;
  // Config del backoffice: si la sección está deshabilitada o restringida por acceso, redirigir
  const GATED = ['recursos', 'cocina', 'finanzas', 'operacion', 'bienestar', 'personal'];
  if (GATED.includes(activeSection) && !canSeeSection(activeSection)) activeSection = 'dashboard';

  return (
    <div className="shell">
      <Sidebar />
      <main className="main">
        <div style={{ minHeight: 'calc(100vh - 150px)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: 1 }}>
            {activeSection === 'dashboard' && <Dashboard />}
            {activeSection === 'personas' && <Census />}
            {activeSection === 'recursos' && <Recursos initial={initial} />}
            {activeSection === 'cocina' && <Cocina initial={initial} />}
            {activeSection === 'finanzas' && <Finanzas initial={initial} />}
            {activeSection === 'operacion' && <Operacion initial={initial} />}
            {activeSection === 'bienestar' && <Bienestar initial={initial} />}
            {activeSection === 'personal' && <Roles />}
            {activeSection === 'privacy' && <PrivacyPolicy />}
          </div>
          <Footer />
        </div>
      </main>
      <OnboardingTutorial />
      <MobileShell />
    </div>
  );
}
