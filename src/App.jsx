import { useApp } from './context/AppContext';
import EmergencyBanner from './components/EmergencyBanner';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Needs from './pages/Needs';
import Orgs from './pages/Orgs';
import Exterior from './pages/Exterior';
import Login from './pages/Login';
import Admin from './pages/Admin';

export default function App() {
  const { view } = useApp();

  return (
    <>
      <EmergencyBanner />
      <Navbar />
      {view === 'home' && <Home />}
      {view === 'needs' && <Needs />}
      {view === 'orgs' && <Orgs />}
      {view === 'exterior' && <Exterior />}
      {view === 'login' && <Login />}
      {view === 'admin' && <Admin />}
      <footer className="footer">
        <p><b>Ayuda en Camino</b> · Coordinación ciudadana de ayuda humanitaria · Venezuela 2026</p>
        <p style={{ marginTop: 6 }}>Prototipo — los datos se guardan localmente en tu navegador.</p>
      </footer>
    </>
  );
}
