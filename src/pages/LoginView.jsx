import { useState } from 'react';
import {
  Flame,
  LogIn,
  UserPlus,
  AlertTriangle,
  Play,
  Eye,
  EyeOff,
  Check,
  Mail,
  ArrowLeft,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';

export default function LoginView({ initialMessage = '', onClearInitialMessage } = {}) {
  const {
    loginPassword,
    register,
    loginGoogle,
    loginDemo,
    requestPasswordReset,
    loginAvailability,
  } = useStore();

  const [mode, setMode] = useState('login');
  const [resetMode, setResetMode] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  const googleAvailable =
    typeof loginGoogle === 'function' && loginAvailability?.google !== false;
  const successBanner = resetSuccess || initialMessage;

  const clearFeedback = () => {
    setError('');
    setResetSuccess('');
    if (typeof onClearInitialMessage === 'function') onClearInitialMessage();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!email.trim() || !password) {
      setError('Ingresa correo y clave para continuar.');
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setError('Ingresa tu nombre completo para crear la cuenta.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('La clave debe tener al menos 8 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginPassword(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }
    } catch (err) {
      setError(String(err?.message || 'No se pudo completar el acceso.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    clearFeedback();
    const targetEmail = resetEmail.trim();
    if (!targetEmail) {
      setError('Ingresa tu correo electronico para enviar el enlace de recuperacion.');
      return;
    }
    if (typeof requestPasswordReset !== 'function') {
      setError('El restablecimiento de clave no esta disponible en este entorno.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(targetEmail);
      setResetSuccess(
        `Solicitud enviada a ${targetEmail}. Revisa tu bandeja de entrada o spam para crear una clave nueva.`,
      );
    } catch (err) {
      setError(String(err?.message || 'No se pudo enviar el enlace de restablecimiento.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    clearFeedback();
    setSubmitting(true);
    try {
      await loginGoogle();
    } catch (err) {
      setError(String(err?.message || 'No se pudo iniciar sesion con Google.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    clearFeedback();
    setSubmitting(true);
    try {
      await loginDemo();
    } catch (err) {
      setError(String(err?.message || 'No se pudo iniciar el modo demo.'));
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
              Bodeguita Rosita
            </div>
            <div style={{ fontSize: 12.5, color: '#A1A1AA' }}>
              Sistema privado de ventas, inventario y fiados
            </div>
          </div>
        </div>

        <div className="login-body">
          <div className="login-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`login-tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setResetMode(false);
                clearFeedback();
              }}
            >
              Iniciar sesion
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`login-tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setResetMode(false);
                clearFeedback();
              }}
            >
              Crear cuenta
            </button>
          </div>

          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 14 }}>
              <div className="alert-content">
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            </div>
          )}

          {successBanner && (
            <div className="alert alert-success" style={{ marginBottom: 14 }}>
              <div className="alert-content">
                <Check size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{successBanner}</span>
              </div>
            </div>
          )}

          {mode === 'login' && resetMode ? (
            <form onSubmit={handlePasswordReset} className="field-group">
              <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                Ingresa el correo de tu cuenta para recibir el enlace de recuperacion.
              </div>

              <div>
                <label className="field-label" htmlFor="auth-reset-email">
                  Correo electronico
                </label>
                <input
                  id="auth-reset-email"
                  type="email"
                  className="input"
                  placeholder="correo@negocio.com"
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (resetSuccess) setResetSuccess('');
                  }}
                  disabled={submitting}
                  autoComplete="email"
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', padding: '11px 16px' }}
                disabled={submitting}
              >
                <Mail size={16} />
                <span>{submitting ? 'Enviando...' : 'Enviar enlace de recuperacion'}</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ width: '100%' }}
                disabled={submitting}
                onClick={() => {
                  setResetMode(false);
                  clearFeedback();
                }}
              >
                <ArrowLeft size={14} />
                <span>Volver a iniciar sesion</span>
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="field-group">
                {mode === 'register' && (
                  <div>
                    <label className="field-label" htmlFor="auth-name">
                      Nombre completo
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      className="input"
                      placeholder="Ej. Carlos Perez"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={submitting}
                      autoComplete="name"
                    />
                  </div>
                )}

                <div>
                  <label className="field-label" htmlFor="auth-email">
                    Correo electronico
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    className="input"
                    placeholder="correo@negocio.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                    autoComplete="email"
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="auth-pass">
                    Clave
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="auth-pass"
                      type={showPass ? 'text' : 'password'}
                      className="input"
                      style={{ paddingRight: 38 }}
                      placeholder="Minimo 8 caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submitting}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '11px 16px' }}
                  disabled={submitting}
                >
                  {mode === 'login' ? <LogIn size={16} /> : <UserPlus size={16} />}
                  <span>
                    {submitting
                      ? 'Procesando...'
                      : mode === 'login'
                        ? 'Entrar al sistema'
                        : 'Registrar cuenta'}
                  </span>
                </button>
              </form>

              {mode === 'login' && (
                <div style={{ marginTop: 8, textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{ color: 'var(--ink-secondary)' }}
                    onClick={() => {
                      setResetEmail(email.trim());
                      setResetMode(true);
                      clearFeedback();
                    }}
                  >
                    Olvide mi clave
                  </button>
                </div>
              )}
            </>
          )}

          <div className="divider-text">o acceso rapido</div>

          <div className="stack-sm">
            {googleAvailable ? (
              <button
                type="button"
                className="btn btn-outline"
                style={{ width: '100%', padding: '10px 14px' }}
                onClick={handleGoogle}
                disabled={submitting}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.3C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l4-3.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l4 3.1c.9-2.9 3.6-5 6.7-5z"
                  />
                </svg>
                <span>Continuar con Google</span>
              </button>
            ) : (
              loginAvailability?.google === false && (
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', textAlign: 'center' }}>
                  Acceso con Google deshabilitado; inicia con correo y clave o Modo Demo.
                </div>
              )
            )}

            <button
              type="button"
              className="btn btn-dark"
              style={{ width: '100%', padding: '10px 14px' }}
              onClick={handleDemo}
              disabled={submitting}
            >
              <Play size={15} />
              <span>Probar Modo Demo Local</span>
            </button>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', textAlign: 'center' }}>
              El modo demo guarda cambios localmente en este navegador con el catalogo inicial.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
