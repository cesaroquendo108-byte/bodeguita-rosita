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
  const { user, loading } = useStore();
  const [activeTab, setActiveTab] = useState('pos');

  if (!user) {
    return <LoginView />;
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
