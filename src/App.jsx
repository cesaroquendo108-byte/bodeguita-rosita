import { useState } from 'react';
import { StoreProvider, useStore } from './context/StoreContext.jsx';
import Layout from './components/Layout.jsx';
import LoginView from './pages/LoginView.jsx';
import PosView from './pages/PosView.jsx';
import InventoryView from './pages/InventoryView.jsx';
import DashboardView from './pages/DashboardView.jsx';
import DebtsView from './pages/DebtsView.jsx';
import ExpensesView from './pages/ExpensesView.jsx';
import SalesHistoryView from './pages/SalesHistoryView.jsx';
import SettingsTeamView from './pages/SettingsTeamView.jsx';

function Shell() {
  const { user, isDemo, role, roleResolved, loading, logout } = useStore();
  const [activeTab, setActiveTab] = useState('pos');

  if (!user) {
    return <LoginView />;
  }

  if (!isDemo && roleResolved && role === 'regular') {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-hero">
            <div className="brand-badge" style={{ width: 42, height: 42, borderRadius: 11 }}>
              R
            </div>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>
                Bodeguita Rosita
              </div>
              <div style={{ fontSize: 12.5, color: '#A1A1AA' }}>
                Sistema privado de administracion y ventas
              </div>
            </div>
          </div>
          <div className="login-body stack-md">
            <div className="alert alert-danger">
              <div className="alert-content">
                <span>
                  Acceso restringido. La cuenta <strong>{user.email}</strong> no tiene permisos
                  autorizados para ingresar al sistema.
                </span>
              </div>
            </div>
            <button type="button" className="btn btn-dark" onClick={logout}>
              Cerrar sesion
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Layout activeTab={activeTab} setActiveTab={setActiveTab} loading={loading}>
      {activeTab === 'pos' && <PosView onGoInventory={() => setActiveTab('inventory')} />}
      {activeTab === 'inventory' && <InventoryView />}
      {activeTab === 'dashboard' && <DashboardView onGoTab={setActiveTab} />}
      {activeTab === 'debts' && <DebtsView />}
      {activeTab === 'expenses' && <ExpensesView />}
      {activeTab === 'sales' && <SalesHistoryView />}
      {activeTab === 'settings' && <SettingsTeamView />}
    </Layout>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
