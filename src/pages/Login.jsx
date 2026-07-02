import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { STATES, ORG_TYPES } from '../data/mockData';

export default function Login() {
  const { login, navigate, registerOrganization } = useApp();
  const [tab, setTab] = useState('login');
  const [showPass, setShowPass] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [reg, setReg] = useState({ name: '', type: ORG_TYPES[0], state: STATES[0], city: '', address: '', contactName: '', contactPhone: '' });
  const [regOk, setRegOk] = useState(false);

  const submitLogin = (e) => {
    e.preventDefault();
    const res = login(form.email, form.password);
    if (res.ok) navigate('admin');
    else setError(res.error);
  };

  const submitRegister = (e) => {
    e.preventDefault();
    if (!reg.name.trim() || !reg.contactName.trim() || !reg.contactPhone.trim()) {
      setError('Completa al menos: nombre de la organización, contacto y teléfono.');
      return;
    }
    registerOrganization(reg);
    setRegOk(true);
    setError('');
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-tabs">
          <button className={tab === 'login' ? 'active' : ''} onClick={() => { setTab('login'); setError(''); }}>
            Iniciar Sesión
          </button>
          <button className={tab === 'register' ? 'active' : ''} onClick={() => { setTab('register'); setError(''); }}>
            Registrar Organización
          </button>
        </div>

        {error && <div className="login-err">{error}</div>}

        {tab === 'login' ? (
          <form onSubmit={submitLogin}>
            <div className="field">
              <label>Correo electrónico</label>
              <input
                type="email"
                placeholder="correo@organizacion.org"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                autoComplete="username"
              />
            </div>
            <div className="field">
              <label>Contraseña</label>
              <div className="input-wrap">
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  autoComplete="current-password"
                />
                <button type="button" className="eye-btn" onClick={() => setShowPass(!showPass)} aria-label="Mostrar contraseña">
                  {showPass ? '🙈' : '👁️'}
                </button>
              </div>
            </div>
            <button type="button" className="forgot">¿Olvidaste tu contraseña?</button>
            <button type="submit" className="btn-primary">Ingresar al Sistema</button>
            <p className="login-hint">Cuenta demo del refugio: mama@refugio.org · refugio2026</p>
          </form>
        ) : regOk ? (
          <div className="success-check">
            <div className="circle">✓</div>
            <h4>Solicitud enviada</h4>
            <p>Tu organización quedó registrada y pasará por verificación. Te contactaremos al teléfono indicado.</p>
            <button className="btn-primary" style={{ marginTop: 18 }} onClick={() => { setTab('login'); setRegOk(false); }}>
              Volver al inicio de sesión
            </button>
          </div>
        ) : (
          <form onSubmit={submitRegister}>
            <div className="field">
              <label>Nombre de la organización</label>
              <input value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} placeholder="Refugio / ONG / Centro" />
            </div>
            <div className="field">
              <label>Tipo</label>
              <select value={reg.type} onChange={(e) => setReg({ ...reg, type: e.target.value })}>
                {ORG_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Estado</label>
              <select value={reg.state} onChange={(e) => setReg({ ...reg, state: e.target.value })}>
                {STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Ciudad</label>
              <input value={reg.city} onChange={(e) => setReg({ ...reg, city: e.target.value })} placeholder="Ciudad" />
            </div>
            <div className="field">
              <label>Dirección detallada</label>
              <input value={reg.address} onChange={(e) => setReg({ ...reg, address: e.target.value })} placeholder="Punto de referencia claro" />
            </div>
            <div className="field">
              <label>Persona de contacto</label>
              <input value={reg.contactName} onChange={(e) => setReg({ ...reg, contactName: e.target.value })} placeholder="Nombre y apellido" />
            </div>
            <div className="field">
              <label>Teléfono</label>
              <input value={reg.contactPhone} onChange={(e) => setReg({ ...reg, contactPhone: e.target.value })} placeholder="04XX-XXXXXXX" inputMode="tel" />
            </div>
            <button type="submit" className="btn-primary">Registrar organización</button>
          </form>
        )}
      </div>
    </div>
  );
}
