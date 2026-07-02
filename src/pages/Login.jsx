import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { ROLES } from '../data/mockData';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
    <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C41 35.4 44 30.2 44 24c0-1.3-.1-2.6-.4-3.9z"/>
  </svg>
);

export default function Login() {
  const { loginGoogle, loginDemo, firebaseReady } = useArocha();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setBusy(true); setError('');
    try {
      await loginGoogle();
    } catch (e) {
      setError(e.message || 'No se pudo iniciar sesión con Google.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo">A</div>
        <h1>Arocha</h1>
        <p className="tag">Portal de Control Interno de Refugios</p>

        {error && <div className="badge critico" style={{ display: 'block', marginBottom: 14, padding: 10, textTransform: 'none', letterSpacing: 0 }}>{error}</div>}

        {firebaseReady ? (
          <button className="btn-google" onClick={handleGoogle} disabled={busy}>
            <GoogleIcon /> {busy ? 'Conectando…' : 'Iniciar Sesión con Google'}
          </button>
        ) : (
          <>
            <button className="btn-google" onClick={() => setError('Firebase aún no está configurado. Usa un acceso demo o agrega las credenciales VITE_FIREBASE_* .')}>
              <GoogleIcon /> Iniciar Sesión con Google
            </button>
            <div style={{ marginTop: 16, textAlign: 'left' }}>
              <p style={{ color: 'var(--text-3)', fontSize: '0.74rem', marginBottom: 8, textAlign: 'center' }}>— accesos demo por rol —</p>
              {Object.entries(ROLES).map(([key, r]) => (
                <button
                  key={key}
                  className="btn-ghost"
                  style={{ display: 'block', width: '100%', marginBottom: 8, textAlign: 'left' }}
                  onClick={() => loginDemo(key)}
                >
                  <b>{key === 'admin' ? '👑' : key === 'collaborator' ? '✏️' : '👁️'} {r.label}</b>
                  <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 2 }}>{r.desc}</span>
                </button>
              ))}
            </div>
          </>
        )}

        <p className="login-note">
          Refugio Arocha · Colegio del Municipio Sucre, Miranda<br />
          Acceso restringido al personal autorizado.
        </p>
      </div>
    </div>
  );
}
