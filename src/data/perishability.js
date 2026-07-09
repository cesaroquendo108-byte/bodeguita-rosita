// ============================================================
// Perecibilidad de insumos — fuente: FDA/FoodSafety.gov cold storage
// charts + practica del refugio (proteinas SIEMPRE al congelador).
//
// La regla de oro: a un perecedero NO se le exige stock para 30 dias.
// Su "stock objetivo" es la demanda de SU ciclo de reposicion; tener
// menos que eso es faltante real, tener el ciclo cubierto es estar
// abastecido (aunque falte para el mes), y tener mas es riesgo de merma.
// ============================================================

export const PERISH_TIERS = {
  fresco_critico: {
    label: 'Fresco crítico',
    ico: '🥬',
    cycleDays: 4,
    buyNote: 'Comprar 2 veces por semana',
    life: '2 - 5 días',
    badge: 'critico',
  },
  fresco: {
    label: 'Fresco',
    ico: '🍊',
    cycleDays: 7,
    buyNote: 'Reposición semanal',
    life: '1 - 2 semanas',
    badge: 'pendiente',
  },
  raiz: {
    label: 'Raíz / larga vida',
    ico: '🥔',
    cycleDays: 14,
    buyNote: 'Reposición quincenal (lugar oscuro, seco y ventilado)',
    life: '2 - 4 semanas',
    badge: 'pendiente',
  },
  refrigerado: {
    label: 'Refrigerado',
    ico: '🧀',
    cycleDays: 15,
    buyNote: 'Quincenal en nevera',
    life: '2 - 3 semanas refrigerado',
    badge: 'encamino',
  },
  congelado: {
    label: 'Congelado',
    ico: '🧊',
    cycleDays: 30,
    buyNote: 'Compra mensual — SIEMPRE directo al congelador (-18°C)',
    life: '9+ meses congelado',
    badge: 'encamino',
  },
  seco: {
    label: 'No perecedero',
    ico: '🌾',
    cycleDays: 30,
    buyNote: 'Compra mensual completa (despensa seca)',
    life: '6+ meses',
    badge: 'adquirido',
  },
};

// Orden importa: gana la primera regla que haga match.
const RULES = [
  // Hojas y hierbas frescas + yuca (oxida en 2-3 dias pelada o golpeada)
  [/cilantro|cebollin|perejil|lechuga|acelga|espinaca|apio\b|yuca/, 'fresco_critico'],
  // Frutas y hortalizas de semana
  [/calabacin|pimenton|tomate|aguacate|platano|cambur|lechosa|melon|patilla|naranja|limon|guayaba|pina\b|fruta/, 'fresco'],
  // Raices y bulbos de larga vida (FDA: papas 4-8 semanas, cebollas semanas, zanahoria 3-4 sem)
  [/\bpapa\b|papas|cebolla|zanahoria|\bname\b|ocumo|batata|remolacha|repollo|\bajo\b|jengibre/, 'raiz'],
  // Proteinas animales: en este refugio TODO va al congelador (pollo congelado: 9 meses FDA)
  [/pollo|gallina|carne|res\b|molida|pescado|atun fresco|cerdo|chuleta|costilla|chorizo|salchicha/, 'congelado'],
  // Lacteos y charcuteria refrigerados
  [/queso|mantequilla|margarina|jamon|mortadela|huevo|yogurt|crema de leche|nata/, 'refrigerado'],
  // Todo lo demas (harina, arroz, pasta, granos, azucar, sal, aceite, leche en polvo,
  // cafe, papelon, salsas selladas, cubitos, enlatados, agua) = despensa seca
];

const normName = (s) => String(s || '').toLowerCase()
  .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
  .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n');

export function perishTierKey(name) {
  const n = normName(name);
  for (const [re, tier] of RULES) if (re.test(n)) return tier;
  return 'seco';
}

export function perishTierOf(name) {
  const key = perishTierKey(name);
  return { key, ...PERISH_TIERS[key] };
}

// Estado de abastecimiento segun el ciclo del tier (NO contra los 30 dias):
//  - faltante: stock por debajo de lo que exige el ciclo de reposicion
//  - abastecido: cubre su ciclo (aunque no cubra el mes — se repone)
//  - merma: perecedero con mas stock del que se consumira antes de dañarse
export function cycleStatus({ name, dailyGrams, stockGrams }) {
  const tier = perishTierOf(name);
  const targetGrams = dailyGrams * tier.cycleDays;
  // margen de seguridad 10% para no alertar por redondeos de empaque
  if (stockGrams < targetGrams * 0.9) {
    return { tier, targetGrams, state: 'faltante', missingGrams: Math.max(0, targetGrams - stockGrams) };
  }
  // riesgo de merma: mas de 2 ciclos acumulados de un perecedero de vida corta
  if (tier.cycleDays <= 14 && stockGrams > targetGrams * 2) {
    return { tier, targetGrams, state: 'merma', excessGrams: stockGrams - targetGrams };
  }
  return { tier, targetGrams, state: 'abastecido', missingGrams: 0 };
}
