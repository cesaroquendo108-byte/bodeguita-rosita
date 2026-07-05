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
import Activities from './pages/Activities';
import Habitability from './pages/Habitability';
import LogBook from './pages/LogBook';
import Shifts from './pages/Shifts';
import AuditReport from './pages/AuditReport';
import Roles from './pages/Roles';
import PsychologicalAssistance from './pages/PsychologicalAssistance';

export default function App() {
  const { user, view } = useArocha();

  if (!user) return <Login />;

  return (
    <div className="shell">
      <Sidebar />
      <main className="main">
        {view === 'dashboard' && <Dashboard />}
        {view === 'census' && <Census />}
        {view === 'wallet' && <Wallet />}
        {view === 'requirements' && <Requirements />}
        {view === 'inventory' && <Inventory />}
        {view === 'fiscalizacion' && <Fiscalizacion />}
        {view === 'planner' && <Planner />}
        {view === 'activities' && <Activities />}
        {view === 'habitability' && <Habitability />}
        {view === 'logbook' && <LogBook />}
        {view === 'shifts' && <Shifts />}
        {view === 'audit' && <AuditReport />}
        {view === 'roles' && <Roles />}
        {view === 'psicologia' && <PsychologicalAssistance />}
      </main>
    </div>
  );
}
