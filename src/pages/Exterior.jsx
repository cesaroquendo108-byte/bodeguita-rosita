import { useState } from 'react';
import { EXTERIOR_INFO } from '../data/mockData';

const COUNTRIES = Object.keys(EXTERIOR_INFO);

export default function Exterior() {
  const [country, setCountry] = useState(null);
  const info = country ? EXTERIOR_INFO[country] : null;

  return (
    <div className="exterior">
      <h1><span className="heart">♡</span> AYUDAR DESDE EL EXTERIOR</h1>
      <p className="section-sub">
        Si estás fuera de Venezuela también puedes sumar. Elige tu país para ver los canales
        verificados de envío y aporte.
      </p>

      <div className="country-btns">
        {COUNTRIES.map((c) => (
          <button
            key={c}
            className={`country-btn ${country === c ? 'active' : ''}`}
            onClick={() => setCountry(c)}
          >
            {c === 'Argentina' ? '🇦🇷' : c === 'España' ? '🇪🇸' : '🌐'} {c}
          </button>
        ))}
      </div>

      {info && (
        <div className="country-info" key={country}>
          <h3>{info.title}</h3>
          {info.lines.map((l, i) => <p key={i}>{l}</p>)}
        </div>
      )}
    </div>
  );
}
