/**
 * Normaliza texto para busqueda sin tildes, en minusculas y con espacios colapsados.
 */
export function normSearchText(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export const PYRO_SYNONYM_GROUPS = [
  ['torta', 'tortas', 'bateria', 'baterias', 'bombeador', 'bombeadores', 'show', 'misil', 'missil'],
  ['volcan', 'volcanes', 'fuente', 'fuentes', 'cono', 'conos', 'fountain'],
  ['bengala', 'bengalas', 'chispita', 'chispitas', 'estrellita', 'estrellitas', 'varita', 'varitas'],
  [
    'cohete',
    'cohetes',
    'cohetico',
    'coheticos',
    'volador',
    'voladores',
    'rocket',
    'silbador',
    'silvador',
    'triki',
    'traki',
    'tumbacasa',
    'cebollita',
    'cebollitas',
    'fosforito',
    'fosforitos',
  ],
  ['vela', 'velas', 'romana', 'romanas', 'candela', 'candelas', 'candelilla', 'candelillas'],
  ['trueno', 'truenos', 'petardo', 'petardos', 'mortero', 'morteros', 'cracker', 'crackers', 'minifo', 'boom'],
  ['giratorio', 'chispero', 'abejita', 'trompito', 'trompo'],
  ['globo', 'lantern', 'linterna', 'farol'],
  ['snap', 'snaps', 'pop', 'chicle', 'bolita', 'bolitas'],
];

const SYNONYM_LOOKUP = (() => {
  const map = new Map();
  for (const group of PYRO_SYNONYM_GROUPS) {
    const normalizedGroup = [];
    for (const rawTerm of group) {
      const term = normSearchText(rawTerm);
      if (term && !normalizedGroup.includes(term)) {
        normalizedGroup.push(term);
      }
    }
    for (const term of normalizedGroup) {
      const existing = map.get(term);
      if (!existing) {
        map.set(term, normalizedGroup);
      } else {
        const merged = Array.from(new Set([...existing, ...normalizedGroup]));
        for (const mTerm of merged) {
          map.set(mTerm, merged);
        }
      }
    }
  }
  return map;
})();

/**
 * Expande los sinonimos de pirotecnia para palabras normalizadas de 3 o mas caracteres.
 */
export function expandPyroTerms(normQuery) {
  const q = normSearchText(normQuery);
  if (!q) return [];

  const tokens = q.split(' ');
  const variants = [];
  const seen = new Set();

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;
    if (!seen.has(token)) {
      seen.add(token);
      variants.push(token);
    }
    if (token.length < 3) continue;
    const group = SYNONYM_LOOKUP.get(token);
    if (!group) continue;
    for (let j = 0; j < group.length; j += 1) {
      const alt = group[j];
      if (!seen.has(alt)) {
        seen.add(alt);
        variants.push(alt);
      }
    }
  }

  return variants;
}

function buildHaystack(fieldsOrText) {
  if (fieldsOrText === null || fieldsOrText === undefined) return '';
  if (Array.isArray(fieldsOrText)) {
    const parts = [];
    for (let i = 0; i < fieldsOrText.length; i += 1) {
      const val = fieldsOrText[i];
      if (val !== null && val !== undefined && val !== false && val !== '') {
        parts.push(String(val));
      }
    }
    return normSearchText(parts.join(' '));
  }
  return normSearchText(fieldsOrText);
}

/**
 * Evalua si todos los tokens de la consulta (o sus sinonimos) aparecen en el texto/campos.
 */
export function matchesSearchQuery(fieldsOrText, rawQuery) {
  const q = normSearchText(rawQuery);
  if (!q) return true;

  const haystack = buildHaystack(fieldsOrText);
  if (!haystack) return false;

  const tokens = q.split(' ');
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;

    const variants = expandPyroTerms(token);
    let tokenMatched = false;
    for (let j = 0; j < variants.length; j += 1) {
      if (haystack.includes(variants[j])) {
        tokenMatched = true;
        break;
      }
    }
    if (!tokenMatched) return false;
  }

  return true;
}
