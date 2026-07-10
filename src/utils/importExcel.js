// ============================================================
// Importacion de Excel al censo — logica pura (sin UI).
// Las instituciones mandan excels "rudimentarios" con columnas
// arbitrarias; aqui se detecta el encabezado, se mapea cada
// columna a un campo del censo (heuristica local o IA) y se
// normalizan los valores fila por fila.
// ============================================================

export const CENSUS_FIELDS = [
  { id: 'ignorar', label: '— Ignorar columna —' },
  { id: 'name', label: 'Nombre completo' },
  { id: 'surname', label: 'Apellido (se une al nombre)' },
  { id: 'ci', label: 'Cédula (C.I.)' },
  { id: 'age', label: 'Edad' },
  { id: 'birthdate', label: 'Fecha de nacimiento (calcula edad)' },
  { id: 'sex', label: 'Sexo' },
  { id: 'phone', label: 'Teléfono' },
  { id: 'email', label: 'Correo' },
  { id: 'condition', label: 'Condición / patología' },
  { id: 'medication', label: 'Medicación' },
  { id: 'familyGroup', label: 'Grupo familiar' },
  { id: 'parish', label: 'Parroquia' },
  { id: 'municipality', label: 'Municipio' },
  { id: 'state', label: 'Estado (ubicación)' },
  { id: 'marital_status', label: 'Estado civil' },
  { id: 'schooling', label: 'Escolaridad' },
  { id: 'last_company_worked', label: 'Ocupación / último empleo' },
  { id: 'rif', label: 'RIF' },
];

const normHeader = (s) => String(s || '').toLowerCase()
  .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
  .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n')
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Reglas heuristicas: gana la primera que haga match sobre el encabezado normado.
const HEADER_RULES = [
  [/nombre.*apellido|nombre completo|nombres y apellidos/, 'name'],
  [/^apellidos?\b/, 'surname'],
  [/^nombres?\b/, 'name'],
  [/cedula|c ?i$|^ci\b|documento|identificacion|dni/, 'ci'],
  [/fecha.*nac|nacimiento|f nac/, 'birthdate'],
  [/^edad\b|anos cumplidos/, 'age'],
  [/sexo|genero/, 'sex'],
  [/telefono|celular|movil|contacto/, 'phone'],
  [/correo|email|e mail/, 'email'],
  [/estado civil/, 'marital_status'],
  [/condicion|patologia|enfermedad|discapacidad|salud|afectacion/, 'condition'],
  [/medicament|medicacion|tratamiento/, 'medication'],
  [/familia|nucleo|grupo fam|jefe de/, 'familyGroup'],
  [/parroquia/, 'parish'],
  [/municipio/, 'municipality'],
  [/^estado\b|entidad/, 'state'],
  [/escolaridad|educacion|grado|nivel educativo/, 'schooling'],
  [/ocupacion|profesion|oficio|empleo|trabajo|empresa/, 'last_company_worked'],
  [/\brif\b/, 'rif'],
];

export function heuristicMapping(headers) {
  const mapping = {};
  for (const h of headers) {
    const n = normHeader(h);
    let field = 'ignorar';
    for (const [re, f] of HEADER_RULES) {
      if (re.test(n)) { field = f; break; }
    }
    mapping[h] = field;
  }
  return mapping;
}

/**
 * Detecta la fila de encabezados: primera fila con >= 2 celdas de texto no vacias.
 * Devuelve { headers, dataRows } donde dataRows son arreglos alineados a headers.
 */
export function detectTable(rows) {
  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const cells = (rows[i] || []).filter((c) => String(c).trim() !== '');
    const texty = cells.filter((c) => typeof c === 'string' && /[a-zA-ZáéíóúñÁÉÍÓÚÑ]{3,}/.test(c));
    if (cells.length >= 2 && texty.length >= 2) { headerIdx = i; break; }
  }
  if (headerIdx === -1) return { headers: [], dataRows: [] };
  const rawHeaders = rows[headerIdx].map((h, i) => String(h).trim() || `Columna ${i + 1}`);
  const dataRows = rows.slice(headerIdx + 1)
    .filter((r) => (r || []).some((c) => String(c).trim() !== ''));
  return { headers: rawHeaders, dataRows };
}

const normSex = (v) => {
  const s = normHeader(v);
  if (/^f|femenin|mujer|hembra|nina/.test(s)) return 'Femenino';
  if (/^m$|^masc|hombre|varon|nino/.test(s)) return 'Masculino';
  return 'Sin determinar';
};

const cleanCi = (v) => String(v || '').replace(/[^0-9]/g, '');

const ageFromBirthdate = (v) => {
  // Acepta Date de xlsx, "dd/mm/aaaa", "aaaa-mm-dd" o serial de Excel
  let d = null;
  if (v instanceof Date) d = v;
  else if (typeof v === 'number' && v > 20000 && v < 60000) {
    d = new Date(Math.round((v - 25569) * 86400 * 1000)); // serial Excel -> epoch
  } else {
    const s = String(v || '').trim();
    let m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s);
    if (m) d = new Date(Number(m[3].length === 2 ? '19' + m[3] : m[3]), Number(m[2]) - 1, Number(m[1]));
    else { const t = Date.parse(s); if (!Number.isNaN(t)) d = new Date(t); }
  }
  if (!d || Number.isNaN(d.getTime())) return '';
  const age = Math.floor((Date.now() - d.getTime()) / (365.25 * 86400 * 1000));
  return age >= 0 && age <= 120 ? String(age) : '';
};

/**
 * Convierte las filas crudas en fichas del censo segun el mapeo columna->campo.
 * Devuelve { people, invalid } — invalid = filas sin nombre utilizable.
 */
export function rowsToPeople(headers, dataRows, mapping) {
  const people = [];
  let invalid = 0;
  for (const row of dataRows) {
    const p = {};
    headers.forEach((h, i) => {
      const field = mapping[h];
      if (!field || field === 'ignorar') return;
      const raw = row[i];
      const val = raw instanceof Date ? raw : String(raw ?? '').trim();
      if (val === '' || val === null) return;
      switch (field) {
        case 'name': p.name = p.name ? `${val} ${p.name}` : String(val); break;
        case 'surname': p.name = p.name ? `${p.name} ${val}` : String(val); break;
        case 'ci': p.ci = cleanCi(val); break;
        case 'age': { const a = parseInt(String(val).replace(/\D/g, ''), 10); if (a >= 0 && a <= 120) p.age = String(a); break; }
        case 'birthdate': { if (!p.age) { const a = ageFromBirthdate(raw); if (a) p.age = a; } break; }
        case 'sex': p.sex = normSex(val); break;
        case 'phone': p.phone = String(val).replace(/[^0-9+]/g, ''); break;
        case 'email': p.email = String(val).toLowerCase(); break;
        case 'condition': p.condition = String(val); break;
        case 'medication': p.medication = String(val); break;
        case 'familyGroup': p.familyGroup = String(val); break;
        case 'parish': p.parish = String(val); break;
        case 'municipality': p.municipality = String(val); break;
        case 'state': p.state = String(val); break;
        case 'marital_status': p.marital_status = String(val); break;
        case 'schooling': p.schooling = String(val); break;
        case 'last_company_worked': p.last_company_worked = String(val).toUpperCase(); break;
        case 'rif': p.rif = String(val).toUpperCase(); break;
        default: break;
      }
    });
    if (!p.name || p.name.length < 3) { invalid++; continue; }
    people.push(p);
  }
  return { people, invalid };
}
