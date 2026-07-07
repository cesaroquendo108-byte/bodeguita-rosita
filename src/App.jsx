import { useArocha } from './context/ArochaContext';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Census from './pages/Census';
import Wallet from './pages/Wallet';
import Requirements from './pages/Requirements';
import Inventory from './pages/Inventory';
import Fiscalizacion from './pages/Fiscalizacion';
import Planner from './pages/Planner';
import Recetas from './pages/Recetas';
import Activities from './pages/Activities';
import Habitability from './pages/Habitability';
import LogBook from './pages/LogBook';
import Shifts from './pages/Shifts';
import AuditReport from './pages/AuditReport';
import Roles from './pages/Roles';
import PsychologicalAssistance from './pages/PsychologicalAssistance';
import Complaints from './pages/Complaints';
import Deliveries from './pages/Deliveries';
import Requisitions from './pages/Requisitions';
import OnboardingTutorial from './components/OnboardingTutorial';
import Footer from './components/Footer';
import PrivacyPolicy from './pages/PrivacyPolicy';

export default function App() {
  const { user, view, role } = useArocha();

  if (!user) return <Login />;

  const isRegular = role === 'regular';
  const allowedViews = ['census', 'requirements', 'inventory', 'shifts', 'complaints', 'requisitions', 'privacy'];
  const activeView = isRegular && !allowedViews.includes(view) ? 'census' : view;

  return (
    <div className="shell">
      <Sidebar />
      <main className="main">
        <div style={{ minHeight: 'calc(100vh - 150px)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: 1 }}>
            {activeView === 'dashboard' && <Dashboard />}
            {activeView === 'census' && <Census />}
            {activeView === 'wallet' && <Wallet />}
            {activeView === 'requirements' && <Requirements />}
            {activeView === 'inventory' && <Inventory />}
            {activeView === 'fiscalizacion' && <Fiscalizacion />}
            {activeView === 'planner' && <Planner />}
            {activeView === 'recetas' && <Recetas />}
            {activeView === 'activities' && <Activities />}
            {activeView === 'habitability' && <Habitability />}
            {activeView === 'logbook' && <LogBook />}
            {activeView === 'shifts' && <Shifts />}
            {activeView === 'audit' && <AuditReport />}
            {activeView === 'roles' && <Roles />}
            {activeView === 'psicologia' && <PsychologicalAssistance />}
            {activeView === 'complaints' && <Complaints />}
            {activeView === 'deliveries' && <Deliveries />}
            {activeView === 'requisitions' && <Requisitions />}
            {activeView === 'privacy' && <PrivacyPolicy />}
          </div>
          <Footer />
        </div>
      </main>
      <OnboardingTutorial />
    </div>
  );
}
