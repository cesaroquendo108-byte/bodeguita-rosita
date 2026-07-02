import { useArocha } from './context/ArochaContext';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Census from './pages/Census';
import Wallet from './pages/Wallet';
import Requirements from './pages/Requirements';
import Inventory from './pages/Inventory';
import Planner from './pages/Planner';
import Activities from './pages/Activities';
import Roles from './pages/Roles';

export default function App() {
  const { user, authLoading, view } = useArocha();

  if (authLoading) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="login-logo">A</div>
          <p className="tag">Cargando sesión…</p>
        </div>
      </div>
    );
  }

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
        {view === 'planner' && <Planner />}
        {view === 'activities' && <Activities />}
        {view === 'roles' && <Roles />}
      </main>
    </div>
  );
}
