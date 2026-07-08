import { useArocha } from './context/ArochaContext';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Census from './pages/Census';
import Recursos from './pages/Recursos';
import Cocina from './pages/Cocina';
import Finanzas from './pages/Finanzas';
import Operacion from './pages/Operacion';
import Bienestar from './pages/Bienestar';
import Roles from './pages/Roles';
import OnboardingTutorial from './components/OnboardingTutorial';
import Footer from './components/Footer';
import PrivacyPolicy from './pages/PrivacyPolicy';
import { sectionOf, SECTION_OF, REGULAR_SECTIONS } from './nav';

export default function App() {
  const { user, view, role } = useArocha();

  if (!user) return <Login />;

  const section = sectionOf(view);
  // deep-link: si la vista es una vista antigua (ej. "inventory"), abrir esa pestaña
  const initial = SECTION_OF[view] ? view : undefined;

  const isRegular = role === 'regular';
  const activeSection = isRegular && !REGULAR_SECTIONS.includes(section) && section !== 'privacy' ? 'personas' : section;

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
    </div>
  );
}
