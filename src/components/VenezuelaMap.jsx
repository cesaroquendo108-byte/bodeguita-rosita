import { useApp } from '../context/AppContext';

/**
 * Mapa vectorial simplificado de Venezuela con hotspots pulsantes
 * en las zonas criticas. Clic en un hotspot filtra las necesidades
 * por ese estado.
 */
const HOTSPOTS = [
  { state: 'La Guaira', x: 208, y: 60, label: 'La Guaira' },
  { state: 'Distrito Capital', x: 222, y: 78, label: 'Dtto. Capital' },
  { state: 'Miranda', x: 248, y: 88, label: 'Miranda' },
  { state: 'Aragua', x: 188, y: 88, label: 'Aragua' },
  { state: 'Carabobo', x: 165, y: 82, label: 'Carabobo' },
];

// Contorno simplificado de Venezuela (estilizado)
const OUTLINE = `
  M 60 90
  C 52 74, 62 58, 78 52
  C 88 48, 96 52, 102 46
  C 112 36, 128 34, 140 40
  C 152 46, 160 42, 172 44
  C 186 46, 196 40, 210 44
  C 224 48, 236 44, 250 50
  C 262 54, 276 52, 288 58
  C 300 64, 314 62, 326 70
  C 338 78, 352 76, 360 88
  C 368 100, 362 112, 368 124
  C 374 136, 386 142, 384 156
  C 382 170, 368 176, 362 188
  C 356 200, 360 214, 350 224
  C 340 234, 324 232, 314 240
  C 304 248, 300 262, 288 266
  C 276 270, 264 262, 252 264
  C 240 266, 232 276, 220 274
  C 208 272, 204 260, 194 254
  C 184 248, 170 250, 162 242
  C 154 234, 156 220, 148 212
  C 140 204, 126 204, 118 196
  C 110 188, 112 174, 104 166
  C 96 158, 82 158, 74 150
  C 66 142, 70 128, 64 118
  C 58 108, 64 100, 60 90
  Z
`;

export default function VenezuelaMap() {
  const { navigate } = useApp();

  return (
    <div className="map-wrap">
      <svg viewBox="0 0 430 300" xmlns="http://www.w3.org/2000/svg" aria-label="Mapa de Venezuela con zonas de emergencia">
        <path className="map-outline" d={OUTLINE} />
        {/* Lago de Maracaibo sugerido */}
        <ellipse cx="92" cy="98" rx="14" ry="20" fill="rgba(56,189,248,0.08)" stroke="rgba(56,189,248,0.3)" strokeWidth="1" />
        {HOTSPOTS.map((h) => (
          <g
            key={h.state}
            className="hotspot"
            onClick={() => navigate('needs', { state: h.state })}
            role="button"
            aria-label={`Ver necesidades en ${h.state}`}
          >
            <circle className="pulse" cx={h.x} cy={h.y} r="7" style={{ transformOrigin: `${h.x}px ${h.y}px` }} />
            <circle className="dot" cx={h.x} cy={h.y} r="5" />
            <text x={h.x + 10} y={h.y - 8}>{h.label}</text>
          </g>
        ))}
      </svg>
      <p className="map-hint">Toca un punto rojo para ver las necesidades de esa zona</p>
    </div>
  );
}
