import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  Flame,
  KeyRound,
  Eye,
  EyeOff,
  AlertTriangle,
  ArrowLeft,
} from 'lucide-react';
import { StoreProvider, useStore } from './context/StoreContext.jsx';
import Layout from './components/Layout.jsx';
import LoginView from './pages/LoginView.jsx';
import PosView from './pages/PosView.jsx';

const InventoryView = React.lazy(() => import('./pages/InventoryView.jsx'));
const DashboardView = React.lazy(() => import('./pages/DashboardView.jsx'));
const DebtsView = React.lazy(() => import('./pages/DebtsView.jsx'));
const ExpensesView = React.lazy(() => import('./pages/ExpensesView.jsx'));
const SalesHistoryView = React.lazy(() => import('./pages/SalesHistoryView.jsx'));
const SettingsTeamView = React.lazy(() => import('./pages/SettingsTeamView.jsx'));

function extractResetTokenFromLocation() {
  if (typeof window === 'undefined' || !window.location) return '';
  try {
    const pathname = String(window.location.pathname || '');
    const pathMatch = /^\/restablecer\/([^/?#]+)\/?$/i.exec(pathname);
    if (pathMatch && pathMatch[1]) {
      return decodeURIComponent(pathMatch[1]).trim();
    }
    const params = new URLSearchParams(window.location.search || '');
    const queryToken = params.get('reset_token') || params.get('token') || '';
    if (queryToken) {
      return String(queryToken).trim();
    }
    const hash = String(window.location.hash || '');
    const hashMatch = /^#\/restablecer\/([^/?#]+)\/?$/i.exec(hash);
    if (hashMatch && hashMatch[1]) {
      return decodeURIComponent(hashMatch[1]).trim();
    }
    return '';
  } catch {
    return '';
  }
}

function clearResetTokenFromUrl() {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    if (/^\/restablecer\/[^/?#]+\/?$/i.test(url.pathname)) {
      url.pathname = '/';
      changed = true;
    }
    if (url.searchParams.has('reset_token')) {
      url.searchParams.delete('reset_token');
      changed = true;
    }
    if (url.searchParams.has('token')) {
      url.searchParams.delete('token');
      changed = true;
    }
    if (/^#\/restablecer\/[^/?#]+\/?$/i.test(url.hash)) {
      url.hash = '';
      changed = true;
    }
    if (changed) {
      const nextSearch = url.searchParams.toString();
      const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash || ''}`;
      window.history.replaceState({}, document.title, nextUrl);
    }
  } catch {
    // Ignorar si history.replaceState no esta disponible
  }
}

function ResetPasswordView({ token, onSuccess, onCancel }) {
  const { confirmPasswordReset } = useStore();
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('El enlace de recuperacion no es valido o falta el token.');
      return;
    }
    if (password.length < 8) {
      setError('La nueva clave debe tener al menos 8 caracteres.');
      return;
    }
    if (password !== passwordConfirm) {
      setError('Las claves no coinciden. Verifica ambos campos.');
      return;
    }
    if (typeof confirmPasswordReset !== 'function') {
      setError('El restablecimiento de clave no esta disponible en este entorno.');
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(token, password, passwordConfirm);
      onSuccess();
    } catch (err) {
      setError(
        String(
          err?.message ||
            'No se pudo actualizar la clave. Es posible que el enlace haya expirado.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-hero">
          <div className="brand-badge" style={{ width: 42, height: 42, borderRadius: 11 }}>
            <Flame size={22} strokeWidth={2.2} />
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>
              Nueva clave - Bodeguita Rosita
            </div>
            <div style={{ fontSize: 12.5, color: '#A1A1AA' }}>
              Define una nueva clave para tu cuenta
            </div>
          </div>
        </div>

        <div className="login-body">
          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 14 }}>
              <div className="alert-content">
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="field-group">
            <div>
              <label className="field-label" htmlFor="reset-new-pass">
                Nueva clave
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="reset-new-pass"
                  type={showPass ? 'text' : 'password'}
                  className="input"
                  style={{ paddingRight: 38 }}
                  placeholder="Minimo 8 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Ocultar clave' : 'Mostrar clave'}
                >
                  {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="reset-confirm-pass">
                Confirmar nueva clave
              </label>
              <input
                id="reset-confirm-pass"
                type={showPass ? 'text' : 'password'}
                className="input"
                placeholder="Repite tu nueva clave"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                disabled={submitting}
                autoComplete="new-password"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px 16px' }}
              disabled={submitting}
            >
              <KeyRound size={16} />
              <span>{submitting ? 'Guardando...' : 'Guardar nueva clave'}</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ width: '100%' }}
              disabled={submitting}
              onClick={onCancel}
            >
              <ArrowLeft size={14} />
              <span>Volver al inicio de sesion</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function Shell() {
  const { user, isDemo, role, roleResolved, loading, logout } = useStore();
  const [activeTab, setActiveTab] = useState('pos');
  const [resetToken, setResetToken] = useState(() => extractResetTokenFromLocation());
  const [loginNotice, setLoginNotice] = useState('');
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  useEffect(() => {
    const winCap = typeof window !== 'undefined' ? window.Capacitor : null;
    const isNative = Boolean(
      winCap?.isNativePlatform?.() || winCap?.Plugins?.App?.addListener,
    );
    if (!isNative) return undefined;

    let disposed = false;
    let listenerHandle = null;

    (async () => {
      let capApp = winCap?.Plugins?.App || null;
      if (!capApp?.addListener) {
        try {
          const pkg = '@capacitor/app';
          const mod = await import(/* @vite-ignore */ pkg);
          capApp = mod?.App || null;
        } catch {
          capApp = null;
        }
      }
      if (disposed || !capApp?.addListener) return;

      try {
        const handle = await capApp.addListener('backButton', ({ canGoBack } = {}) => {
          if (activeTabRef.current !== 'pos') {
            setActiveTab('pos');
            return;
          }
          if (canGoBack && typeof window !== 'undefined' && window.history?.back) {
            window.history.back();
          } else if (typeof capApp.exitApp === 'function') {
            capApp.exitApp();
          }
        });
        if (disposed) {
          handle?.remove?.();
        } else {
          listenerHandle = handle;
        }
      } catch {
        // Ignorar si el plugin nativo App no esta disponible
      }
    })();

    return () => {
      disposed = true;
      try {
        listenerHandle?.remove?.();
      } catch {
        // Ignorar error al desregistrar listener
      }
    };
  }, []);

  if (resetToken) {
    return (
      <ResetPasswordView
        token={resetToken}
        onSuccess={() => {
          clearResetTokenFromUrl();
          if (user && typeof logout === 'function') {
            logout();
          }
          setResetToken('');
          setLoginNotice('Clave actualizada correctamente. Ya puedes iniciar sesion.');
        }}
        onCancel={() => {
          clearResetTokenFromUrl();
          setResetToken('');
        }}
      />
    );
  }

  if (!user) {
    return (
      <LoginView
        initialMessage={loginNotice}
        onClearInitialMessage={() => setLoginNotice('')}
      />
    );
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
      <Suspense
        fallback={
          <div className="card card-pad" style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
            Cargando modulo...
          </div>
        }
      >
        {activeTab === 'inventory' && <InventoryView />}
        {activeTab === 'dashboard' && <DashboardView onGoTab={setActiveTab} />}
        {activeTab === 'debts' && <DebtsView />}
        {activeTab === 'expenses' && <ExpensesView />}
        {activeTab === 'sales' && <SalesHistoryView />}
        {activeTab === 'settings' && <SettingsTeamView />}
      </Suspense>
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
