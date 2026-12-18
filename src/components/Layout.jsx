import { useMemo, useState } from 'react';
import {
  ShoppingBag,
  Package,
  BarChart3,
  Users,
  Receipt,
  Wallet,
  Settings,
  RefreshCw,
  LogOut,
  Flame,
  MoreHorizontal,
  WifiOff,
  Check,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatCaracasDateTime } from '../lib/rates.js';
import { getRoleLabel } from '../lib/permissions.js';

const NAV_ITEMS = [
  { id: 'pos', label: 'Caja POS', shortLabel: 'Pos', icon: ShoppingBag },
  { id: 'inventory', label: 'Inventario', shortLabel: 'Inventario', icon: Package },
  { id: 'debts', label: 'Fiados', shortLabel: 'Fiados', icon: Users },
  { id: 'dashboard', label: 'Resumen', shortLabel: 'Resumen', icon: BarChart3 },
  { id: 'expenses', label: 'Gastos', shortLabel: 'Gastos', icon: Wallet },
  { id: 'sales', label: 'Ventas', shortLabel: 'Ventas', icon: Receipt },
  { id: 'settings', label: 'Ajustes y Equipo', shortLabel: 'Ajustes', icon: Settings },
];

const MORE_TABS = new Set(['expenses', 'sales', 'settings']);

function normalizeRateMode(mode) {
  return String(mode || 'bcv').toLowerCase().includes('par') || String(mode || '').toLowerCase() === 'usdt'
    ? 'paralelo'
    : 'bcv';
}

export default function Layout({ activeTab, setActiveTab, loading, children }) {
  const {
    user,
    isDemo,
    role,
    online,
    syncStatus,
    lastSyncedAt,
    activeRate,
    rateMode,
    setRateMode,
    settings,
    products,
    openDebtsByCustomer,
    logout,
    reloadFromCloud,
  } = useStore();

  const [moreOpen, setMoreOpen] = useState(false);
  const [syncingManual, setSyncingManual] = useState(false);

  const openDebtsCount = Array.isArray(openDebtsByCustomer) ? openDebtsByCustomer.length : 0;

  const missingPriceCount = useMemo(() => {
    if (!Array.isArray(products)) return 0;
    return products.filter((p) => p?.activo !== false && Number(p?.precioUnidadUsd || 0) <= 0).length;
  }, [products]);

  const currentMode = normalizeRateMode(rateMode);
  const businessName = settings?.businessName || settings?.nombreNegocio || 'Bodeguita Rosita';

  const handleToggleRateMode = () => {
    if (typeof setRateMode !== 'function') return;
    setRateMode(currentMode === 'bcv' ? 'paralelo' : 'bcv');
  };

  const handleReload = async () => {
    if (typeof reloadFromCloud !== 'function' || syncingManual) return;
    setSyncingManual(true);
    try {
      await reloadFromCloud();
    } finally {
      setSyncingManual(false);
    }
  };

  const syncDotClass = useMemo(() => {
    if (isDemo) return 'sync-dot demo';
    if (!online) return 'sync-dot offline';
    if (syncStatus === 'syncing' || syncingManual || loading) return 'sync-dot syncing';
    return 'sync-dot';
  }, [isDemo, online, syncStatus, syncingManual, loading]);

  const syncLabel = useMemo(() => {
    if (isDemo) return 'Modo Demo';
    if (!online) return 'Sin red (local)';
    if (role === 'regular') return 'Local (sin rol nube)';
    if (syncStatus === 'syncing' || syncingManual || loading) return 'Sincronizando...';
    if (syncStatus === 'error') return 'Respaldo local';
    return 'En linea';
  }, [isDemo, online, role, syncStatus, syncingManual, loading]);

  const formattedSyncTime = useMemo(() => {
    if (!lastSyncedAt) return null;
    try {
      if (typeof formatCaracasDateTime === 'function') {
        return formatCaracasDateTime(lastSyncedAt) || null;
      }
      const d = new Date(lastSyncedAt);
      if (Number.isNaN(d.getTime())) return null;
      return d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return null;
    }
  }, [lastSyncedAt]);

  const roleLabel = useMemo(() => {
    if (typeof getRoleLabel === 'function') {
      return getRoleLabel(role, isDemo);
    }
    return role || (isDemo ? 'demo' : 'usuario');
  }, [role, isDemo]);

  const activeNavObj = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setMoreOpen(false);
  };

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Navegacion principal">
        <div className="brand-mark">
          <div className="brand-badge">
            <Flame size={18} strokeWidth={2.2} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-title truncate">{businessName}</div>
            <div className="brand-subtitle truncate">
              {isDemo ? 'Demo Local' : 'POS y Control'}
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badgeVal =
              item.id === 'debts' && openDebtsCount > 0
                ? openDebtsCount
                : item.id === 'inventory' && missingPriceCount > 0
                  ? missingPriceCount
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                onClick={() => handleSelectTab(item.id)}
              >
                <span className="sidebar-link-main">
                  <Icon size={17} />
                  <span>{item.label}</span>
                </span>
                {badgeVal !== null && <span className="sidebar-badge">{badgeVal}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="rate-pill-btn"
            style={{ width: '100%', justifyContent: 'space-between' }}
            onClick={handleToggleRateMode}
            title="Cambiar tasa activa entre BCV y Paralelo"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ArrowUpDown size={13} />
              <span>{currentMode === 'bcv' ? 'Tasa BCV' : 'Tasa Paralelo'}</span>
            </span>
            <span className="mono">{formatBs(Number(activeRate || 0))}</span>
          </button>

          <div className="row-between" style={{ fontSize: 12, color: '#A1A1AA' }}>
            <span
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}
              title={formattedSyncTime ? `Ultima sincronizacion: ${formattedSyncTime}` : undefined}
            >
              <span className={syncDotClass} />
              <span className="truncate">{syncLabel}</span>
            </span>
            {!isDemo && (
              <button
                type="button"
                className="btn-ghost"
                style={{
                  border: 'none',
                  padding: '4px 6px',
                  borderRadius: 6,
                  color: '#E4E4E7',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
                onClick={handleReload}
                disabled={syncingManual}
                title={
                  formattedSyncTime
                    ? `Recargar datos desde la nube (Act: ${formattedSyncTime})`
                    : 'Recargar datos desde la nube'
                }
              >
                <RefreshCw size={13} className={syncingManual ? 'spin' : ''} />
              </button>
            )}
          </div>

          {formattedSyncTime && !isDemo && (
            <div
              style={{ fontSize: 11, color: '#A1A1AA', marginTop: -4 }}
              title={`Hora de Caracas: ${formattedSyncTime}`}
            >
              Act: <span className="mono">{formattedSyncTime}</span>
            </div>
          )}

          <div className="sidebar-user">
            <div className="sidebar-user-meta">
              <div className="sidebar-user-name">{user?.name || user?.email || 'Operador'}</div>
              <div className="sidebar-user-role">
                {roleLabel}
              </div>
            </div>
            <button
              type="button"
              className="btn-ghost"
              style={{
                border: '1px solid #2E2E38',
                backgroundColor: '#1F1F26',
                color: '#F5F4EF',
                padding: '6px 8px',
                borderRadius: 8,
                display: 'inline-flex',
                alignItems: 'center',
              }}
              onClick={logout}
              title="Cerrar sesion"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sticky Topbar */}
      <header className="mobile-topbar">
        <div className="brand-mark" style={{ minWidth: 0 }}>
          <div className="brand-badge" style={{ width: 28, height: 28 }}>
            <Flame size={15} strokeWidth={2.2} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-title truncate" style={{ fontSize: 14 }}>
              {businessName}
            </div>
            <div
              className="brand-subtitle truncate"
              style={{ display: 'flex', alignItems: 'center', gap: 5 }}
              title={formattedSyncTime ? `Ultima sincronizacion: ${formattedSyncTime}` : undefined}
            >
              <span className={syncDotClass} />
              <span className="truncate">
                {syncLabel}
                {formattedSyncTime ? ` · ${formattedSyncTime}` : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="rate-pill-btn"
            onClick={handleToggleRateMode}
            title="Cambiar tasa BCV / Paralelo"
          >
            <span>{currentMode === 'bcv' ? 'BCV' : 'USDT'}</span>
            <span className="mono">{Number(activeRate || 0).toFixed(2)}</span>
          </button>

          {!isDemo && (
            <button
              type="button"
              className="rate-pill-btn"
              style={{ padding: '6px 8px' }}
              onClick={handleReload}
              disabled={syncingManual}
              aria-label="Sincronizar"
            >
              <RefreshCw size={13} className={syncingManual ? 'spin' : ''} />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="main-wrap">
        <div className="desktop-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>
              {activeNavObj.label}
            </span>
            {isDemo && <span className="badge badge-accent">Modo Demo (local)</span>}
            {!online && (
              <span className="badge badge-danger">
                <WifiOff size={12} />
                Sin conexion
              </span>
            )}
          </div>

          <div className="row-gap">
            {formattedSyncTime && (
              <span
                style={{ fontSize: 12, color: 'var(--ink-muted)' }}
                title={`Ultima sincronizacion (Caracas): ${formattedSyncTime}`}
              >
                Act: <span className="mono">{formattedSyncTime}</span>
              </span>
            )}

            <button
              type="button"
              className="rate-pill-btn light"
              onClick={handleToggleRateMode}
            >
              <ArrowUpDown size={13} color="var(--accent)" />
              <span>{currentMode === 'bcv' ? 'Tasa BCV:' : 'Paralelo USDT:'}</span>
              <span className="mono" style={{ fontWeight: 700 }}>
                {formatBs(Number(activeRate || 0))}
              </span>
            </button>

            {!isDemo && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleReload}
                disabled={syncingManual || loading}
              >
                <RefreshCw size={13} className={syncingManual || loading ? 'spin' : ''} />
                <span>Sincronizar</span>
              </button>
            )}
          </div>
        </div>

        <main className="main-content">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Navegacion movil">
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'pos' ? 'active' : ''}`}
          onClick={() => handleSelectTab('pos')}
        >
          <ShoppingBag size={18} />
          <span>Pos</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'inventory' ? 'active' : ''}`}
          onClick={() => handleSelectTab('inventory')}
        >
          <Package size={18} />
          <span>Inventario</span>
          {missingPriceCount > 0 && <span className="nav-badge-count">{missingPriceCount}</span>}
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'debts' ? 'active' : ''}`}
          onClick={() => handleSelectTab('debts')}
        >
          <Users size={18} />
          <span>Fiados</span>
          {openDebtsCount > 0 && <span className="nav-badge-count">{openDebtsCount}</span>}
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => handleSelectTab('dashboard')}
        >
          <BarChart3 size={18} />
          <span>Resumen</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${MORE_TABS.has(activeTab) || moreOpen ? 'active' : ''}`}
          onClick={() => setMoreOpen(true)}
        >
          <MoreHorizontal size={18} />
          <span>Mas</span>
        </button>
      </nav>

      {/* Mobile "Mas" Drawer */}
      {moreOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <h3 className="modal-title">Modulos y Cuenta</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setMoreOpen(false)}
                aria-label="Cerrar menu"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body stack-md">
              <div className="stack-sm">
                {NAV_ITEMS.filter((item) => MORE_TABS.has(item.id)).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`btn ${active ? 'btn-primary' : 'btn-outline'}`}
                      style={{ justifyContent: 'flex-start', padding: '12px 14px' }}
                      onClick={() => handleSelectTab(item.id)}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                      {active && <Check size={15} style={{ marginLeft: 'auto' }} />}
                    </button>
                  );
                })}
              </div>

              <div className="card card-pad stack-sm" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                <div className="row-between">
                  <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)', fontWeight: 600 }}>
                    Usuario activo
                  </span>
                  <span className="badge badge-dark">{roleLabel}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>
                  {user?.name || user?.email || 'Operador'}
                </div>
                <div className="row-between" style={{ paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    Tasa activa ({currentMode === 'bcv' ? 'BCV' : 'Paralelo'})
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-xs mono"
                    onClick={handleToggleRateMode}
                  >
                    {formatBs(Number(activeRate || 0))}
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-soft-danger"
                style={{ width: '100%', padding: '11px 14px' }}
                onClick={() => {
                  setMoreOpen(false);
                  logout();
                }}
              >
                <LogOut size={16} />
                <span>Cerrar sesion</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
