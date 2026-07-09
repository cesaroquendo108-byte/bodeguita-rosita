import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { cycleStatus } from '../data/perishability';

// Menu legado (fallback cuando el recetario profesional no esta cargado, ej. modo demo)
const MENU_30_DAYS = [
  { day: 1, week: 1, name: 'Lunes', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 2, week: 1, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 3, week: 1, name: 'Miércoles', meals: { breakfast: 'rec6', lunch: 'rec8', dinner: 'rec7', drink: 'rec9', cafe: 'rec11' } },
  { day: 4, week: 1, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 5, week: 1, name: 'Viernes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },
  { day: 6, week: 1, name: 'Sábado', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec12' } },
  { day: 7, week: 1, name: 'Domingo', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },
  { day: 8, week: 2, name: 'Lunes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: 'rec7', drink: 'rec9', cafe: 'rec12' } },
  { day: 9, week: 2, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 10, week: 2, name: 'Miércoles', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },
  { day: 11, week: 2, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 12, week: 2, name: 'Viernes', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec9', cafe: 'rec12' } },
  { day: 13, week: 2, name: 'Sábado', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 14, week: 2, name: 'Domingo', meals: { breakfast: 'rec7', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },
  { day: 15, week: 3, name: 'Lunes', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 16, week: 3, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 17, week: 3, name: 'Miércoles', meals: { breakfast: 'rec6', lunch: 'rec8', dinner: 'rec7', drink: 'rec9', cafe: 'rec11' } },
  { day: 18, week: 3, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 19, week: 3, name: 'Viernes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },
  { day: 20, week: 3, name: 'Sábado', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec12' } },
  { day: 21, week: 3, name: 'Domingo', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },
  { day: 22, week: 4, name: 'Lunes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: 'rec7', drink: 'rec9', cafe: 'rec12' } },
  { day: 23, week: 4, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 24, week: 4, name: 'Miércoles', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },
  { day: 25, week: 4, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 26, week: 4, name: 'Viernes', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec9', cafe: 'rec12' } },
  { day: 27, week: 4, name: 'Sábado', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 28, week: 4, name: 'Domingo', meals: { breakfast: 'rec7', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },
  { day: 29, week: 5, name: 'Día 29', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 30, week: 5, name: 'Día 30', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
];

// Fichas de conservacion (fuente: FDA / FoodSafety.gov cold storage charts + practica del refugio)
const SHELF_LIFE_INFO = [
  { item: 'Pollo y carnes (congelador -18°C)', type: 'Congelado', life: '9 meses o más', place: 'Congelador SIEMPRE', hint: 'Regla del refugio: la proteína entra directo al congelador. Descongelar en nevera 12-18h antes de cocinar; NUNCA recongelar lo descongelado.' },
  { item: 'Yuca fresca', type: 'Perecedero Crítico', life: '2 - 3 días', place: 'Ambiente (oxida rápido)', hint: 'Pelar, picar y congelar lo que no se use en 2 días: congelada dura meses.' },
  { item: 'Cilantro y Cebollín', type: 'Perecedero Crítico', life: '4 - 5 días', place: 'Lugar fresco / Nevera', hint: 'Comprar 2 veces por semana en cantidades pequeñas. Se marchitan con humedad extrema.' },
  { item: 'Calabacín, Pimentón y Tomate', type: 'Perecedero', life: '1 - 2 semanas', place: 'Fresco y ventilado', hint: 'Reposición semanal. No refrigerar el tomate (pierde sabor).' },
  { item: 'Papas, Cebollas, Ñame y Ocumo', type: 'Raíz / Larga vida', life: '2 - 4 semanas', place: 'Ambiente oscuro, seco y ventilado', hint: 'Sacos ventilados, sin amontonar en el suelo. Papas y cebollas SEPARADAS (se aceleran el daño mutuamente). No refrigerar papas crudas.' },
  { item: 'Queso Duro / Amarillo y Mantequilla', type: 'Refrigerado', life: '2 - 3 semanas', place: 'Nevera', hint: 'Quesos envueltos en papel (no plástico apretado). Compra quincenal.' },
  { item: 'Granos, Pasta, Arroz, Harina, Azúcar, Sal, Aceite', type: 'No Perecedero', life: '6+ meses', place: 'Despensa seca y cerrada', hint: 'Contenedores herméticos contra humedad e insectos. Se compra el mes completo en un solo despacho.' },
];

const fmtG = (g) => (g >= 1000 ? `${(g / 1000).toFixed(1)} kg` : `${Math.round(g)} g`);

export default function Requisitions() {
  const { demographics, recipes, inventory, kitchenPlan30 } = useArocha();
  const [peopleCount, setPeopleCount] = useState(demographics.presentCount || 60);
  const [flourPerArepa, setFlourPerArepa] = useState(125);
  const [activeTab, setActiveTab] = useState('despachos');

  const usingRecetario = Boolean(kitchenPlan30);

  // Factores de empaque para el calculo legado
  const gpu = {
    'Pollo picado (bolsa)': 3000, 'Queso Duro (caja)': 2500, 'Queso Amarillo (pieza)': 2500,
    'Yuca (kg)': 1000, 'Ñame (kg)': 1000, 'Ocumo (kg)': 1000,
    'Calabacín (cesta)': 15000, 'Pimentón (cesta)': 15000, 'Papa (cesta)': 15000,
    'Zanahoria (cesta)': 15000, 'Cebolla (cesta)': 15000, 'Cebollín (cesta)': 15000,
    'Cilantro (kg)': 1000, 'Lentejas (kg)': 1000, 'Arroz (bulto)': 24000, 'Pasta Corta (bulto)': 12000,
    'Harina de Maíz (bulto)': 20000, 'Leche en polvo (bulto)': 10000, 'Mantequilla (caja)': 10000,
    'Azúcar (bulto)': 20000, 'Papelón (bulto)': 24000, 'Café (kg)': 1000, 'Aceite comestible (caja)': 12000,
    'Sal (bulto)': 20000, 'Bebida Konga (caja)': 10000, 'Salsa de Tomate (galón)': 3800, 'Salsa de Ajo (galón)': 3800,
    'Cubito de caldo (kg)': 1000, 'Carmencita (kg)': 1000, 'Color de cocina (kg)': 1000, 'Agua mineral': 1000,
  };
  const units = {
    'Pollo picado (bolsa)': 'bolsas', 'Queso Duro (caja)': 'piezas', 'Queso Amarillo (pieza)': 'piezas',
    'Yuca (kg)': 'kg', 'Ñame (kg)': 'kg', 'Ocumo (kg)': 'kg',
    'Calabacín (cesta)': 'cestas', 'Pimentón (cesta)': 'cestas', 'Papa (cesta)': 'cestas',
    'Zanahoria (cesta)': 'cestas', 'Cebolla (cesta)': 'cestas', 'Cebollín (cesta)': 'cestas',
    'Cilantro (kg)': 'kg', 'Lentejas (kg)': 'kg', 'Arroz (bulto)': 'bultos', 'Pasta Corta (bulto)': 'bultos',
    'Harina de Maíz (bulto)': 'bultos', 'Leche en polvo (bulto)': 'bultos', 'Mantequilla (caja)': 'cajas',
    'Azúcar (bulto)': 'bultos', 'Papelón (bulto)': 'bultos', 'Café (kg)': 'kg', 'Aceite comestible (caja)': 'cajas',
    'Sal (bulto)': 'bultos', 'Bebida Konga (caja)': 'cajas', 'Salsa de Tomate (galón)': 'galones', 'Salsa de Ajo (galón)': 'galones',
    'Cubito de caldo (kg)': 'kg', 'Carmencita (kg)': 'kg', 'Color de cocina (kg)': 'kg', 'Agua mineral': 'litros',
  };

  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
    .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n').trim();

  // ---- Calculo legado (solo si no hay recetario profesional) ----
  const legacyTotals = useMemo(() => {
    if (usingRecetario) return {};
    const totals = {};
    MENU_30_DAYS.forEach((d) => {
      const processMeal = (mealKey) => {
        const recipeIds = Array.isArray(d.meals[mealKey]) ? d.meals[mealKey] : [d.meals[mealKey]];
        recipeIds.forEach((rid) => {
          const recipe = recipes.find((r) => r.id === rid);
          if (!recipe) return;
          recipe.ingredients.forEach((ing) => {
            let name = ing.name;
            if (name === 'Sal') name = 'Sal (bulto)';
            if (name === 'Harina Juana (paquete 1kg)') name = 'Harina de Maíz (bulto)';
            let grams = ing.grams;
            if (name === 'Harina de Maíz (bulto)') grams = flourPerArepa;
            totals[name] = (totals[name] || 0) + grams * peopleCount;
          });
        });
      };
      ['breakfast', 'lunch', 'dinner', 'drink', 'cafe'].forEach((k) => d.meals[k] && processMeal(k));
    });
    return totals;
  }, [usingRecetario, peopleCount, flourPerArepa, recipes]);

  // ---- Filas unificadas del plan (recetario real O legado), con perecibilidad ----
  const planRows = useMemo(() => {
    if (usingRecetario) {
      return kitchenPlan30.rows.map((r) => ({
        name: r.name, unit: r.unit,
        demand30Grams: r.demand30, daily: r.daily,
        stock: r.stock, stockGrams: r.stockGrams,
        tier: r.tier, state: r.cycleState, targetGrams: r.targetGrams,
        buyNowUnits: r.unitsCycle, buyNowGrams: r.buyCycleGrams,
        buy30Units: r.units30, buy30Grams: r.buy30,
        buyFactor: r.buyFactor || 1, gpu: r.gpu,
        price: (inventory.find((i) => norm(i.name) === norm(r.name)) || {}).unitCost || 0,
        costCycle: r.costCycle, cost30: r.cost30, daysLeft: r.daysLeft,
      }));
    }
    // Legado: misma logica de ciclo sobre los totales del menu fijo
    return Object.entries(legacyTotals).map(([name, grams]) => {
      const factor = gpu[name] || 1000;
      const invItem = inventory.find((i) => norm(i.name) === norm(name));
      const stock = invItem ? Math.round(Number(invItem.stock) || 0) : 0;
      const stockGrams = stock * factor;
      const daily = grams / 30;
      const cyc = cycleStatus({ name, dailyGrams: daily, stockGrams });
      const price = invItem ? (Number(invItem.price_usd || invItem.unitCost) || 0) : 0;
      const buyNowGrams = cyc.state === 'faltante' ? cyc.missingGrams : 0;
      const buyNowUnits = Math.ceil(buyNowGrams / factor);
      const buy30Grams = Math.max(0, grams - stockGrams);
      const buy30Units = Math.ceil(buy30Grams / factor);
      return {
        name, unit: units[name] || 'unidades',
        demand30Grams: grams, daily, stock, stockGrams,
        tier: cyc.tier, state: cyc.state, targetGrams: cyc.targetGrams,
        buyNowUnits, buyNowGrams, buy30Units, buy30Grams, buyFactor: 1, gpu: factor,
        price, costCycle: buyNowUnits * price, cost30: buy30Units * price,
        daysLeft: daily > 0 ? Math.floor(stockGrams / daily) : 999,
      };
    }).sort((a, b) => a.daysLeft - b.daysLeft);
  }, [usingRecetario, kitchenPlan30, legacyTotals, inventory]);

  const totals = useMemo(() => {
    const monthCost = usingRecetario
      ? kitchenPlan30.monthTotal
      : planRows.reduce((s, r) => s + Math.ceil(r.demand30Grams / r.gpu) * r.price, 0);
    const buyNowCost = planRows.reduce((s, r) => s + (r.costCycle || 0), 0);
    const faltantes = planRows.filter((r) => r.state === 'faltante').length;
    const mermas = planRows.filter((r) => r.state === 'merma').length;
    const hasPriceInfo = planRows.some((r) => r.price > 0);
    return { monthCost, buyNowCost, faltantes, mermas, hasPriceInfo };
  }, [planRows, usingRecetario, kitchenPlan30]);

  // ---- Despachos escalonados por perecibilidad ----
  const batches = useMemo(() => {
    const out = {
      inicial: { ico: '🚀', label: 'Despacho Inicial (hoy)', desc: '100% de secos y congelados del mes + primer ciclo de frescos y refrigerados.', items: [] },
      biweek: { ico: '🥬', label: 'Reposición 2x/semana', desc: 'Frescos críticos (hojas, yuca): cantidades pequeñas, martes y viernes.', items: [] },
      weekly: { ico: '🍊', label: 'Reposición Semanal (días 8, 15, 22)', desc: 'Frutas y hortalizas de semana.', items: [] },
      quincenal: { ico: '🧀', label: 'Reposición Quincenal (día 15)', desc: 'Raíces de larga vida, quesos y refrigerados.', items: [] },
    };
    for (const r of planRows) {
      const cycleUnits = Math.max(1, Math.ceil((r.targetGrams * r.buyFactor) / r.gpu));
      const label = (g, u) => (u !== null && u !== undefined ? `${u} ${r.unit}` : fmtG(g));
      if (r.tier.cycleDays >= 30) {
        // secos y congelados: todo el mes va en el despacho inicial (solo lo que falta)
        if ((r.buy30Units ?? 0) > 0 || r.buy30Grams > 0) {
          out.inicial.items.push({ name: r.name, qty: label(r.buy30Grams, r.buy30Units), tier: r.tier });
        }
      } else {
        // perecederos: primer ciclo al inicial + reposiciones del tamaño de SU ciclo
        if (r.state === 'faltante') {
          out.inicial.items.push({ name: r.name, qty: label(r.buyNowGrams, r.buyNowUnits), tier: r.tier });
        }
        const target = { fresco_critico: 'biweek', fresco: 'weekly', raiz: 'quincenal', refrigerado: 'quincenal' }[r.tier.key] || 'weekly';
        out[target].items.push({ name: r.name, qty: `${Math.max(1, Math.ceil((r.targetGrams * r.buyFactor) / r.gpu))} ${r.unit} (${fmtG(r.targetGrams)})`, tier: r.tier, cycleUnits });
      }
    }
    return out;
  }, [planRows]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🚚 Plan de Despachos y Requisiciones</h1>
          <p className="page-sub">
            {usingRecetario
              ? `Un solo plan, calculado con el recetario profesional (menú económico) para ${kitchenPlan30.comensales} comensales del censo, escalonado por perecibilidad.`
              : 'Plan estimado con el menú base (inicia sesión con tu cuenta real para usar el recetario profesional).'}
          </p>
        </div>
      </div>

      {/* Controles del simulador — solo aplican al calculo legado */}
      {!usingRecetario && (
        <div className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <div style={{ flex: '1 1 200px' }} className="field">
            <label style={{ fontWeight: 700 }}>👥 Simular Población (Personas)</label>
            <input type="number" min="1" max="500" value={peopleCount} onChange={(e) => setPeopleCount(Math.max(1, Number(e.target.value) || 1))} />
          </div>
          <div style={{ flex: '1 1 200px' }} className="field">
            <label style={{ fontWeight: 700 }}>🫓 Gramos de Harina por Arepa</label>
            <input type="number" min="10" max="300" value={flourPerArepa} onChange={(e) => setFlourPerArepa(Math.max(10, Number(e.target.value) || 10))} />
          </div>
        </div>
      )}

      {/* NAV TABS */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 20, gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
        {[['despachos', '📅 Plan de Despachos'], ['caducidad', '⏱️ Tiempos de Conservación'], ['calendario', '🍽️ Menú del Mes']].map(([id, label]) => (
          <button key={id} className="btn-ghost" onClick={() => setActiveTab(id)}
            style={activeTab === id ? { borderBottom: '3px solid var(--accent)', color: 'var(--accent-dark)', fontWeight: 700 } : {}}>
            {label}
          </button>
        ))}
      </div>

      {/* ===== PLAN UNIFICADO ===== */}
      {activeTab === 'despachos' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent)' }}>
              <div className="stat-label">💲 Costo Mensual Proyectado</div>
              <div className="stat-val" style={{ color: 'var(--accent-dark)', fontSize: '1.7rem', fontWeight: 800 }}>
                {totals.monthCost > 0 ? `$${Math.round(totals.monthCost)} USD` : '---'}
              </div>
              <div className="stat-desc">Alimentación de 30 días {usingRecetario ? `· $${kitchenPlan30.perCapitaDay.toFixed(2)} por persona/día` : ''}</div>
            </div>
            <div className="stat-card" style={{ borderLeft: '4px solid var(--critical)' }}>
              <div className="stat-label">🛒 Compra Inmediata (por ciclo)</div>
              <div className="stat-val" style={{ color: 'var(--critical)', fontSize: '1.7rem', fontWeight: 800 }}>
                {totals.buyNowCost > 0 ? `$${Math.round(totals.buyNowCost)} USD` : '$0 USD'}
              </div>
              <div className="stat-desc">Solo lo que falta del ciclo de cada insumo — sin sobre-stock perecedero</div>
            </div>
            {usingRecetario && (
              <div className="stat-card" style={{ borderLeft: '4px solid var(--medium)' }}>
                <div className="stat-label">⏳ Autonomía de Bodega</div>
                <div className="stat-val" style={{ fontSize: '1.7rem', fontWeight: 800, color: kitchenPlan30.supplyDays <= 3 ? 'var(--critical)' : kitchenPlan30.supplyDays <= 7 ? 'var(--medium)' : 'var(--low)' }}>
                  {kitchenPlan30.supplyDays} días
                </div>
                <div className="stat-desc">{kitchenPlan30.bottleneck ? `Limita: ${kitchenPlan30.bottleneck.name}` : '—'}</div>
              </div>
            )}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--info)' }}>
              <div className="stat-label">📊 Precios Scraper</div>
              <div className="stat-val" style={{ fontSize: '1.1rem', fontWeight: 700, margin: '8px 0' }}>
                {totals.hasPriceInfo ? '✅ Sincronizados' : '⏳ Esperando VPS'}
              </div>
              <div className="stat-desc">{totals.faltantes} faltante(s) de ciclo · {totals.mermas} riesgo(s) de merma</div>
            </div>
          </div>

          <div className="panel" style={{ borderLeft: '4px solid var(--accent)' }}>
            <div className="page-head" style={{ marginBottom: 10 }}>
              <h3 className="panel-title" style={{ margin: 0 }}>📦 Consumo de 30 días vs. stock objetivo por perecibilidad</h3>
              <button className="btn-ghost" onClick={() => window.print()}>🖨️ Imprimir</button>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', marginBottom: 16 }}>
              La demanda de 30 días es referencia de presupuesto. El <b>estado</b> se evalúa contra el <b>stock objetivo del ciclo</b> de cada insumo:
              a un perecedero no se le exige el mes completo — tenerlo sería perder comida y dinero. La proteína se compra por mes porque va <b>directo al congelador</b>.
            </p>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Insumo</th>
                    <th>Perecibilidad</th>
                    <th>Demanda 30d</th>
                    <th>Stock</th>
                    <th>Stock objetivo (ciclo)</th>
                    <th>Precio Ref.</th>
                    <th>Estado / Compra ahora</th>
                  </tr>
                </thead>
                <tbody>
                  {planRows.map((r) => {
                    let badge, cls;
                    if (r.state === 'faltante') {
                      badge = `🔴 Faltan ${r.buyNowUnits !== null && r.buyNowUnits !== undefined ? `${r.buyNowUnits} ${r.unit}` : fmtG(r.buyNowGrams)} (ciclo ${r.tier.cycleDays}d)`;
                      cls = 'critico';
                    } else if (r.state === 'merma') {
                      badge = '🟡 Riesgo de merma — no comprar, consumir primero';
                      cls = 'pendiente';
                    } else {
                      badge = `🟢 Abastecido (ciclo ${r.tier.cycleDays}d cubierto)`;
                      cls = 'adquirido';
                    }
                    return (
                      <tr key={r.name} style={{ background: r.state === 'faltante' ? 'rgba(239,68,68,0.04)' : 'transparent' }}>
                        <td style={{ fontWeight: 600 }}>{r.name}</td>
                        <td>
                          <span className={`badge ${r.tier.badge}`} style={{ textTransform: 'none', fontSize: '0.7rem' }} title={r.tier.buyNote}>
                            {r.tier.ico} {r.tier.label}
                          </span>
                        </td>
                        <td>{fmtG(r.demand30Grams)}</td>
                        <td style={{ fontWeight: 600, color: r.stock > 0 ? 'var(--text-1)' : 'var(--text-3)' }}>{r.stock} {r.unit}</td>
                        <td style={{ fontWeight: 600 }}>{fmtG(r.targetGrams)} <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>({r.tier.cycleDays} días)</span></td>
                        <td>{r.price > 0 ? `$${Number(r.price).toFixed(2)}` : '---'}</td>
                        <td><span className={`badge ${cls}`} style={{ textTransform: 'none', fontSize: '0.74rem', fontWeight: 700 }}>{badge}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Despachos escalonados */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
            {Object.entries(batches).map(([key, batch]) => (
              <div key={key} className="panel" style={key === 'inicial' ? { borderTop: '4px solid var(--accent)' } : { borderTop: '4px solid var(--info)' }}>
                <h4 style={{ margin: '0 0 6px', fontSize: '0.98rem', fontWeight: 800 }}>{batch.ico} {batch.label}</h4>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-3)', margin: '0 0 12px' }}>{batch.desc}</p>
                <div style={{ maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
                  {batch.items.length === 0 ? (
                    <p className="empty-state" style={{ padding: 10 }}>Nada pendiente en este despacho. ✅</p>
                  ) : batch.items.map((it) => (
                    <div key={it.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: '0.82rem' }}>
                      <span>{it.tier.ico} {it.name}</span>
                      <b style={{ whiteSpace: 'nowrap' }}>{it.qty}</b>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== CONSERVACION ===== */}
      {activeTab === 'caducidad' && (
        <div className="panel" style={{ borderLeft: '4px solid var(--critical)' }}>
          <h3 className="panel-title">🛡️ Protocolos de Conservación y Caducidad</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-2)', marginBottom: 20 }}>
            Reglas de almacenamiento del campamento (fuente: tablas de conservación FDA/FoodSafety.gov). Estos tiempos definen los ciclos de compra del plan de despachos.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            {SHELF_LIFE_INFO.map((s, index) => {
              let badgeClass = 'adquirido';
              if (s.type === 'Perecedero Crítico') badgeClass = 'critico';
              else if (s.type === 'Perecedero' || s.type === 'Raíz / Larga vida' || s.type === 'Refrigerado') badgeClass = 'pendiente';
              else if (s.type === 'Congelado') badgeClass = 'encamino';
              return (
                <div key={index} className="stat-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <b style={{ fontSize: '0.92rem' }}>{s.item}</b>
                    <span className={`badge ${badgeClass}`} style={{ fontSize: '0.64rem', textTransform: 'none', whiteSpace: 'nowrap' }}>{s.type}</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}>
                    <div>⏱️ Vida útil: <b style={{ color: 'var(--text-1)' }}>{s.life}</b></div>
                    <div>📍 Almacén: <i>{s.place}</i></div>
                  </div>
                  <div style={{ fontSize: '0.74rem', background: 'var(--card-2)', padding: 8, borderRadius: 6, border: '1px solid var(--border)', color: 'var(--text-2)', marginTop: 'auto' }}>
                    {s.hint}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== MENU DEL MES ===== */}
      {activeTab === 'calendario' && (
        <div className="panel">
          <h3 className="panel-title">🍽️ Calendario de Menús para 30 Días</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-2)', marginBottom: 20 }}>
            {usingRecetario ? 'Menú económico generado con el recetario profesional (recetas más baratas y viables primero).' : 'Menú base de referencia.'}
          </p>
          <div className="table-wrap" style={{ maxHeight: 500, overflowY: 'auto' }}>
            <table className="data">
              <thead>
                <tr><th>Día</th><th>Semana</th><th>Día de Semana</th><th>Desayuno</th><th>Almuerzo</th><th>Cena</th></tr>
              </thead>
              <tbody>
                {kitchenPlan30?.days ? (
                  kitchenPlan30.days.map((d) => (
                    <tr key={d.day} style={Math.floor((d.day - 1) / 7) % 2 === 1 ? { background: 'var(--card-2)' } : {}}>
                      <td style={{ fontWeight: 700 }}>Día {d.day}</td>
                      <td>Semana {Math.floor((d.day - 1) / 7) + 1}</td>
                      <td>{['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][(d.day - 1) % 7]}</td>
                      {d.meals.map((m) => (
                        <td key={m.meal} style={{ fontSize: '0.86rem' }}>
                          {m.meal === 'Desayuno' ? '🍳 ' : m.meal === 'Almuerzo' ? '🍲 ' : '🌙 '}
                          {m.recipes.map((r) => r.name).join(' + ') || '—'}
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  MENU_30_DAYS.map((d) => {
                    const getRecipeName = (id) => {
                      if (!id) return '';
                      if (Array.isArray(id)) return id.map((rId) => recipes.find((r) => r.id === rId)?.name || rId).join(' + ');
                      return recipes.find((r) => r.id === id)?.name || id;
                    };
                    return (
                      <tr key={d.day} style={d.week % 2 === 0 ? { background: 'var(--card-2)' } : {}}>
                        <td style={{ fontWeight: 700 }}>Día {d.day}</td>
                        <td>Semana {d.week === 5 ? 'Cierre' : d.week}</td>
                        <td>{d.name}</td>
                        <td>🍳 {getRecipeName(d.meals.breakfast)}</td>
                        <td>🍲 {getRecipeName(d.meals.lunch)}</td>
                        <td>🌙 {getRecipeName(d.meals.dinner)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
