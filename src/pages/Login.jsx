import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
    <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C41 35.4 44 30.2 44 24c0-1.3-.1-2.6-.4-3.9z"/>
  </svg>
);

export default function Login({ onBack }) {
  const { loginPassword, register, loginGoogle, loginDemo } = useArocha();
  const [tab, setTab] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) {
      setError(e?.response?.message || e?.message || 'Error de conexión con el servidor.');
    } finally { setBusy(false); }
  };

  const submit = (e) => {
    e.preventDefault();
    if (!form.email.trim() || !form.password) return setError('Completa correo y contraseña.');
    if (tab === 'register' && form.password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    run(() => (tab === 'login'
      ? loginPassword(form.email.trim(), form.password)
      : register(form.name.trim() || form.email.split('@')[0], form.email.trim(), form.password)));
  };

  return (
    <div className="login-screen" style={{ position: 'relative', width: '100vw', height: '100vh', background: '#F7F3F2', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(640px 420px at 82% 18%, #FBE8E6 0%, rgba(251,232,230,0) 70%), radial-gradient(560px 400px at 12% 88%, #FBE8E6 0%, rgba(251,232,230,0) 70%)', pointerEvents: 'none' }}></div>
      <div className="login-card" style={{ position: 'relative', background: '#FFFFFF', border: '1px solid #F0E4E2', borderRadius: '24px', padding: '44px 40px', boxShadow: '0 18px 50px rgba(38,34,43,.10)', maxWidth: '440px', zIndex: 2 }}>
        {onBack && (
          <button type="button" onClick={onBack} style={{ display: 'block', background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.85rem', marginBottom: 16, textAlign: 'left', padding: 0 }}>
            ← Volver a la Landing Page
          </button>
        )}
        <div className="login-logo">A</div>
        <h1 style={{ color: '#26222B', fontWeight: 800 }}>Arocha</h1>
        <p className="tag" style={{ color: 'var(--text-3)', fontSize: '0.84rem' }}>Portal de Control Interno de Refugios</p>

        <div className="login-tabs" style={{ display: 'flex', background: 'var(--card-2)', padding: 4, borderRadius: 9, marginBottom: 18 }}>
          <button className={tab === 'login' ? 'btn-primary' : 'btn-ghost'} style={{ flex: 1, padding: 9, border: 'none' }} onClick={() => { setTab('login'); setError(''); }}>Entrar</button>
          <button className={tab === 'register' ? 'btn-primary' : 'btn-ghost'} style={{ flex: 1, padding: 9, border: 'none' }} onClick={() => { setTab('register'); setError(''); }}>Registrarme</button>
        </div>

        {error && <div className="badge critico" style={{ display: 'block', marginBottom: 14, padding: 10, textTransform: 'none', letterSpacing: 0 }}>{error}</div>}

        <form onSubmit={submit} style={{ textAlign: 'left' }}>
          {tab === 'register' && (
            <div className="field">
              <label>Nombre</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Tu nombre" />
            </div>
          )}
          <div className="field">
            <label>Correo</label>
            <input type="email" inputMode="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="correo@ejemplo.com" autoComplete="username" />
          </div>
          <div className="field">
            <label>Contraseña</label>
            <div className="input-wrap" style={{ position: 'relative' }}>
              <input type={showPass ? 'text' : 'password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" autoComplete={tab === 'login' ? 'current-password' : 'new-password'} />
              <button type="button" onClick={() => setShowPass(!showPass)} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none' }}>{showPass ? '🙈' : '👁️'}</button>
            </div>
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={busy}>
            {busy ? 'Conectando…' : tab === 'login' ? 'Ingresar al Sistema' : 'Crear cuenta'}
          </button>
        </form>

        <button className="btn-google" style={{ marginTop: 12 }} disabled={busy}
          onClick={() => run(loginGoogle).catch(() => {})}>
          <GoogleIcon /> Iniciar Sesión con Google
        </button>

        <button className="btn-ghost btn-demo" onClick={() => loginDemo('admin')}>
          Modo demo sin conexión →
        </button>

        <p className="login-note">
          Los usuarios nuevos entran como <b>Regulares</b> (solo lectura) hasta que
          un Administrador les asigne un rol.<br />
          Refugio Arocha · Municipio Sucre, Miranda
        </p>
      </div>
    </div>
  );
}
