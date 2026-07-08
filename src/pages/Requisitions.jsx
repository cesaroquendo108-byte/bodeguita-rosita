import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { CATEGORIES } from '../data/mockData';

const MENU_30_DAYS = [
  // Semana 1 (Menú A)
  { day: 1, week: 1, name: 'Lunes', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 2, week: 1, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 3, week: 1, name: 'Miércoles', meals: { breakfast: 'rec6', lunch: 'rec8', dinner: 'rec7', drink: 'rec9', cafe: 'rec11' } },
  { day: 4, week: 1, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 5, week: 1, name: 'Viernes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },
  { day: 6, week: 1, name: 'Sábado', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec12' } },
  { day: 7, week: 1, name: 'Domingo', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },

  // Semana 2 (Menú B)
  { day: 8, week: 2, name: 'Lunes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: 'rec7', drink: 'rec9', cafe: 'rec12' } },
  { day: 9, week: 2, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 10, week: 2, name: 'Miércoles', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },
  { day: 11, week: 2, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 12, week: 2, name: 'Viernes', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec9', cafe: 'rec12' } },
  { day: 13, week: 2, name: 'Sábado', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 14, week: 2, name: 'Domingo', meals: { breakfast: 'rec7', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },

  // Semana 3 (Menú A - Mismo que Semana 1)
  { day: 15, week: 3, name: 'Lunes', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 16, week: 3, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 17, week: 3, name: 'Miércoles', meals: { breakfast: 'rec6', lunch: 'rec8', dinner: 'rec7', drink: 'rec9', cafe: 'rec11' } },
  { day: 18, week: 3, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } },
  { day: 19, week: 3, name: 'Viernes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },
  { day: 20, week: 3, name: 'Sábado', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec12' } },
  { day: 21, week: 3, name: 'Domingo', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec11' } },

  // Semana 4 (Menú B - Mismo que Semana 2)
  { day: 22, week: 4, name: 'Lunes', meals: { breakfast: 'rec6', lunch: 'rec5', dinner: 'rec7', drink: 'rec9', cafe: 'rec12' } },
  { day: 23, week: 4, name: 'Martes', meals: { breakfast: 'rec2', lunch: 'rec8', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 24, week: 4, name: 'Miércoles', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },
  { day: 25, week: 4, name: 'Jueves', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 26, week: 4, name: 'Viernes', meals: { breakfast: 'rec7', lunch: 'rec8', dinner: 'rec6', drink: 'rec9', cafe: 'rec12' } },
  { day: 27, week: 4, name: 'Sábado', meals: { breakfast: 'rec2', lunch: 'rec3', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec11' } },
  { day: 28, week: 4, name: 'Domingo', meals: { breakfast: 'rec7', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec9', cafe: 'rec12' } },

  // Cierre (Día 29 y 30)
  { day: 29, week: 5, name: 'Día 29', meals: { breakfast: 'rec7', lunch: 'rec3', dinner: 'rec6', drink: 'rec10', cafe: 'rec11' } },
  { day: 30, week: 5, name: 'Día 30', meals: { breakfast: 'rec2', lunch: 'rec5', dinner: ['rec2', 'rec4'], drink: 'rec10', cafe: 'rec12' } }
];

const SHELF_LIFE_INFO = [
  { item: 'Yuca fresca', type: 'Perecedero Crítico', life: '2 - 3 días', place: 'Temperatura ambiente', hint: '⚠ Peligro de oxidación rápida. Pelar, picar y congelar para extender vida útil.' },
  { item: 'Pollo crudo refrigerado', type: 'Perecedero Crítico', life: '1 - 2 días', place: 'Nevera (congelar si es más)', hint: 'Recomendable descongelar lento en nevera de 12-18 horas antes de cocinar.' },
  { item: 'Cilantro y Cebollín', type: 'Perecedero Crítico', life: '4 - 5 días', place: 'Lugar fresco / Nevera', hint: 'Tienden a marchitarse rápidamente si hay humedad extrema.' },
  { item: 'Queso Duro / Amarillo', type: 'Perecedero Moderado', life: '2 - 3 semanas', place: 'Refrigerado', hint: 'Mantener envueltos en papel para quesos, no apretado con plástico.' },
  { item: 'Ocumo y Ñame', type: 'Perecedero Moderado', life: '2 - 3 semanas', place: 'Ambiente fresco y seco', hint: 'Conservar en sacos ventilados, no amontonar en el suelo.' },
  { item: 'Papas y Cebollas enteras', type: 'Perecedero Moderado', life: '2 - 3 semanas', place: 'Ambiente oscuro y seco', hint: 'No refrigerar papas crudas (cambia su sabor). Mantener separadas entre sí.' },
  { item: 'Granos, Pasta, Arroz y Harina', type: 'No Perecedero', life: '6+ meses', place: 'Ambiente seco y cerrado', hint: 'Protegido de humedad e insectos en contenedores herméticos.' }
];

export default function Requisitions() {
  const { demographics, recipes, inventory, kitchenPlan30 } = useArocha();
  const [peopleCount, setPeopleCount] = useState(demographics.presentCount || 60);
  const [flourPerArepa, setFlourPerArepa] = useState(125); // 125g = 8 arepas/kg según usuario
  const [activeTab, setActiveTab] = useState('despachos');

  // Multiplicadores y factores de empaque (gpu)
  const gpu = {
    'Pollo picado (bolsa)': 3000,
    'Queso Duro (caja)': 2500,
    'Queso Amarillo (pieza)': 2500,
    'Yuca (kg)': 1000,
    'Ñame (kg)': 1000,
    'Ocumo (kg)': 1000,
    'Calabacín (cesta)': 15000,
    'Pimentón (cesta)': 15000,
    'Papa (cesta)': 15000,
    'Zanahoria (cesta)': 15000,
    'Cebolla (cesta)': 15000,
    'Cebollín (cesta)': 15000,
    'Cilantro (kg)': 1000,
    'Lentejas (kg)': 1000,
    'Arroz (bulto)': 24000,
    'Pasta Corta (bulto)': 12000,
    'Harina de Maíz (bulto)': 20000,
    'Leche en polvo (bulto)': 10000,
    'Mantequilla (caja)': 10000,
    'Azúcar (bulto)': 20000,
    'Papelón (bulto)': 24000,
    'Café (kg)': 1000,
    'Aceite comestible (caja)': 12000,
    'Sal (bulto)': 20000,
    'Bebida Konga (caja)': 10000,
    'Salsa de Tomate (galón)': 3800,
    'Salsa de Ajo (galón)': 3800,
    'Cubito de caldo (kg)': 1000,
    'Carmencita (kg)': 1000,
    'Color de cocina (kg)': 1000,
    'Agua mineral': 1000
  };

  const units = {
    'Pollo picado (bolsa)': 'bolsas (3kg)',
    'Queso Duro (caja)': 'piezas (2.5kg)',
    'Queso Amarillo (pieza)': 'piezas (2.5kg)',
    'Yuca (kg)': 'kg',
    'Ñame (kg)': 'kg',
    'Ocumo (kg)': 'kg',
    'Calabacín (cesta)': 'cestas (15kg)',
    'Pimentón (cesta)': 'cestas (15kg)',
    'Papa (cesta)': 'cestas (15kg)',
    'Zanahoria (cesta)': 'cestas (15kg)',
    'Cebolla (cesta)': 'cestas (15kg)',
    'Cebollín (cesta)': 'cestas (15kg)',
    'Cilantro (kg)': 'kg',
    'Lentejas (kg)': 'kg',
    'Arroz (bulto)': 'bultos (24kg)',
    'Pasta Corta (bulto)': 'bultos (12kg)',
    'Harina de Maíz (bulto)': 'bultos (20kg)',
    'Leche en polvo (bulto)': 'bultos (10kg)',
    'Mantequilla (caja)': 'cajas (10kg)',
    'Azúcar (bulto)': 'bultos (20kg)',
    'Papelón (bulto)': 'bultos (24kg)',
    'Café (kg)': 'kg',
    'Aceite comestible (caja)': 'cajas (12kg)',
    'Sal (bulto)': 'bultos (20kg)',
    'Bebida Konga (caja)': 'cajas (10kg)',
    'Salsa de Tomate (galón)': 'galones (3.8kg)',
    'Salsa de Ajo (galón)': 'galones (3.8kg)',
    'Cubito de caldo (kg)': 'kg',
    'Carmencita (kg)': 'kg',
    'Color de cocina (kg)': 'kg',
    'Agua mineral': 'litros'
  };

  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
    .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n').trim();

  // Clasificación de caducidad
  const isPerishable = (name) => {
    const n = name.toLowerCase();
    return n.includes('pollo') || n.includes('yuca') || n.includes('ñame') || n.includes('ocumo') || 
           n.includes('queso') || n.includes('cebolla') || n.includes('pimentón') || n.includes('papa') || 
           n.includes('zanahoria') || n.includes('calabacín') || n.includes('cebollín') || n.includes('cilantro');
  };

  // Calcular la demanda día a día
  const dailyDemands = useMemo(() => {
    const days = [];
    MENU_30_DAYS.forEach((d) => {
      const dayGrams = {};
      const addGrams = (ingName, grams) => {
        let name = ingName;
        if (name === 'Sal') name = 'Sal (bulto)';
        if (name === 'Harina Juana (paquete 1kg)') name = 'Harina de Maíz (bulto)';

        // Aplicar ajuste de porción de arepa del usuario si corresponde
        let finalGrams = grams;
        if (name === 'Harina de Maíz (bulto)') {
          if (ingName === 'Harina Juana (paquete 1kg)' || ingName === 'Harina de Maíz (bulto)') {
            finalGrams = flourPerArepa;
          }
        }

        if (!dayGrams[name]) dayGrams[name] = 0;
        dayGrams[name] += finalGrams * peopleCount;
      };

      // Procesar comidas del día
      const processMeal = (mealKey) => {
        const recipeIds = Array.isArray(d.meals[mealKey]) ? d.meals[mealKey] : [d.meals[mealKey]];
        recipeIds.forEach((rid) => {
          const recipe = recipes.find(r => r.id === rid);
          if (recipe) {
            recipe.ingredients.forEach((ing) => {
              addGrams(ing.name, ing.grams);
            });
          }
        });
      };

      if (d.meals.breakfast) processMeal('breakfast');
      if (d.meals.lunch) processMeal('lunch');
      if (d.meals.dinner) processMeal('dinner');
      if (d.meals.drink) processMeal('drink');
      if (d.meals.cafe) processMeal('cafe');

      days.push({ day: d.day, week: d.week, name: d.name, demands: dayGrams });
    });
    return days;
  }, [peopleCount, flourPerArepa, recipes]);

  // Agrupar los totales acumulados de 30 días
  const monthlyTotals = useMemo(() => {
    const totals = {};
    dailyDemands.forEach((d) => {
      Object.entries(d.demands).forEach(([name, grams]) => {
        if (!totals[name]) totals[name] = 0;
        totals[name] += grams;
      });
    });
    return totals;
  }, [dailyDemands]);

  // Generar los despachos semanales (requisiciones)
  const dispatchBatches = useMemo(() => {
    const batches = {
      sem1: { label: 'Despacho Inicial (Semana 1 · Día 1)', items: {}, isInitial: true },
      sem2: { label: 'Despacho Semana 2 (Día 8)', items: {}, isInitial: false },
      sem3: { label: 'Despacho Semana 3 (Día 15)', items: {}, isInitial: false },
      sem4: { label: 'Despacho Semana 4 (Día 22+)', items: {}, isInitial: false }
    };

    // 1. Asignar el 100% de NO PERECEDEROS al despacho inicial
    Object.entries(monthlyTotals).forEach(([name, grams]) => {
      if (!isPerishable(name)) {
        batches.sem1.items[name] = grams;
      }
    });

    // 2. Distribuir PERECEDEROS según la semana de consumo real
    dailyDemands.forEach((d) => {
      let targetBatch = batches.sem1; // Semana 1 (días 1 a 7)
      if (d.day >= 8 && d.day <= 14) targetBatch = batches.sem2;
      else if (d.day >= 15 && d.day <= 21) targetBatch = batches.sem3;
      else if (d.day >= 22) targetBatch = batches.sem4;

      Object.entries(d.demands).forEach(([name, grams]) => {
        if (isPerishable(name)) {
          if (!targetBatch.items[name]) targetBatch.items[name] = 0;
          targetBatch.items[name] += grams;
        }
      });
    });

    return batches;
  }, [dailyDemands, monthlyTotals]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🚚 Control de Requisiciones de Alimentos</h1>
          <p className="page-sub">Planificación de despachos escalonados para evitar mermas por caducidad y sobrestock.</p>
        </div>
      </div>

      {/* ===== CONTROLES DEL SIMULADOR ===== */}
      <div className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 20, background: 'linear-gradient(135deg, rgba(251, 158, 29, 0.08), rgba(0, 114, 188, 0.05))', borderColor: 'var(--accent-border)' }}>
        <div style={{ flex: '1 1 200px' }} className="field">
          <label style={{ fontWeight: 700, color: 'var(--accent-dark)' }}>👥 Simular Población (Personas)</label>
          <input type="number" min="1" max="500" value={peopleCount} onChange={(e) => setPeopleCount(Math.max(1, Number(e.target.value) || 1))} />
          <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>Multiplica las porciones diarias según los refugiados.</span>
        </div>
        <div style={{ flex: '1 1 200px' }} className="field">
          <label style={{ fontWeight: 700, color: 'var(--accent-dark)' }}>🫓 Gramos de Harina por Arepa</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" min="10" max="300" value={flourPerArepa} onChange={(e) => setFlourPerArepa(Math.max(10, Number(e.target.value) || 10))} />
            <select value={flourPerArepa} onChange={(e) => setFlourPerArepa(Number(e.target.value))} style={{ maxWidth: 140 }}>
              <option value={125}>125g (8 arepas/kg)</option>
              <option value={80}>80g (12 arepas/kg)</option>
              <option value={50}>50g (20 arepas/kg)</option>
            </select>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>Ajusta la estimación de masa de harina PAN en el censo.</span>
        </div>
      </div>

      {/* ===== NAV TABS ===== */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 20, gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
        <button className={`btn-ghost ${activeTab === 'despachos' ? 'active-tab' : ''}`} onClick={() => setActiveTab('despachos')} style={activeTab === 'despachos' ? { borderBottom: '3px solid var(--accent)', color: 'var(--accent-dark)', fontWeight: 700 } : {}}>
          📅 Plan de Despachos
        </button>
        <button className={`btn-ghost ${activeTab === 'caducidad' ? 'active-tab' : ''}`} onClick={() => setActiveTab('caducidad')} style={activeTab === 'caducidad' ? { borderBottom: '3px solid var(--accent)', color: 'var(--accent-dark)', fontWeight: 700 } : {}}>
          ⏱️ Tiempos de Conservación
        </button>
        <button className={`btn-ghost ${activeTab === 'calendario' ? 'active-tab' : ''}`} onClick={() => setActiveTab('calendario')} style={activeTab === 'calendario' ? { borderBottom: '3px solid var(--accent)', color: 'var(--accent-dark)', fontWeight: 700 } : {}}>
          🍽️ Menú del Mes
        </button>
        <button className={`btn-ghost ${activeTab === 'recetario' ? 'active-tab' : ''}`} onClick={() => setActiveTab('recetario')} style={activeTab === 'recetario' ? { borderBottom: '3px solid var(--accent)', color: 'var(--accent-dark)', fontWeight: 700 } : {}}>
          🍲 Despacho por Recetario Real
        </button>
      </div>

      {/* ===== DESPACHO CALCULADO CON EL RECETARIO REAL (precios y mermas profesionales) ===== */}
      {activeTab === 'recetario' && (
        !kitchenPlan30 ? (
          <div className="panel"><p className="empty-state">Requiere el recetario profesional (inicia sesión con tu cuenta real). El plan de 30 días se arma en 🍲 Recetas → 📅 Plan 30 días.</p></div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div className="stats-grid">
              <div className="stat-card"><span className="ico">🛒</span><div className="num">${kitchenPlan30.buyCost15.toFixed(2)}</div><div className="lbl">Despacho 1ª quincena</div><div className="extra">días 1–15 del plan</div></div>
              <div className="stat-card"><span className="ico">🚚</span><div className="num">${kitchenPlan30.buyCost30.toFixed(2)}</div><div className="lbl">Compra total 30 días</div><div className="extra">ya descuenta bodega</div></div>
              <div className="stat-card"><span className="ico">💵</span><div className="num">${kitchenPlan30.perCapitaDay.toFixed(2)}</div><div className="lbl">Costo per cápita/día</div><div className="extra">{kitchenPlan30.comensales} comensales del censo</div></div>
              <div className="stat-card"><span className="ico">⏳</span><div className="num" style={{ color: kitchenPlan30.supplyDays <= 3 ? 'var(--critical)' : kitchenPlan30.supplyDays <= 7 ? 'var(--medium)' : 'var(--low)' }}>{kitchenPlan30.supplyDays} días</div><div className="lbl">Autonomía de bodega</div><div className="extra">{kitchenPlan30.bottleneck ? `limita: ${kitchenPlan30.bottleneck.name}` : '—'}</div></div>
            </div>
            <div className="panel">
              <div className="page-head" style={{ marginBottom: 10 }}>
                <h3 className="panel-title" style={{ margin: 0 }}>🚚 Requisición de despacho — demanda real del menú de 30 días</h3>
                <button className="btn-ghost" onClick={() => window.print()}>🖨️ Imprimir</button>
              </div>
              <p className="page-sub" style={{ marginBottom: 10 }}>Calculado con el recetario profesional (mermas + precios reales), no con estimaciones. El detalle día a día está en 🍲 Recetas → 📅 Plan 30 días.</p>
              <div className="table-wrap"><table className="data"><thead><tr><th>Ítem</th><th>Demanda diaria</th><th>Bodega</th><th>Cubre</th><th>Despacho 15d</th><th>Despacho 30d</th><th>Costo 30d</th></tr></thead><tbody>
                {kitchenPlan30.rows.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }} title={r.ingredients.join(', ')}>{r.name}</td>
                    <td>{r.daily >= 1000 ? (r.daily / 1000).toFixed(1) + ' kg' : Math.round(r.daily) + ' g'}</td>
                    <td>{r.stock} {r.unit}</td>
                    <td><span className="badge" style={{ background: r.daysLeft <= 3 ? 'var(--critical)' : r.daysLeft <= 7 ? 'var(--medium)' : 'var(--low)', color: '#fff' }}>{r.daysLeft >= 999 ? '∞' : `${r.daysLeft} días`}</span></td>
                    <td>{r.units15 !== null ? `${r.units15} ${r.unit}` : `${(r.buy15 / 1000).toFixed(1)} kg`}</td>
                    <td style={{ fontWeight: 700 }}>{r.units30 !== null ? `${r.units30} ${r.unit}` : `${(r.buy30 / 1000).toFixed(1)} kg`}</td>
                    <td>${r.cost30.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody></table></div>
            </div>
          </div>
        )
      )}

      {/* ===== VISTA DE DESPACHOS ===== */}
      {activeTab === 'despachos' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Tarjetas de Gastos y Presupuesto */}
          {(() => {
            let totalProjectedCost = 0;
            let totalDeficitCost = 0;
            let hasPriceInfo = false;

            Object.entries(monthlyTotals).forEach(([name, grams]) => {
              const factor = gpu[name] || 1000;
              const equiv = Math.ceil(grams / factor);
              const invItem = inventory.find(i => norm(i.name) === norm(name));
              const price = invItem ? (Number(invItem.price_usd || invItem.unitCost) || 0) : 0;
              if (price > 0) hasPriceInfo = true;
              
              const stockVal = invItem ? Math.round(Number(invItem.stock) || 0) : 0;
              const diff = stockVal - equiv;
              const deficit = diff < 0 ? Math.abs(diff) : 0;

              totalProjectedCost += equiv * price;
              totalDeficitCost += deficit * price;
            });

            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
                <div className="stat-card" style={{ borderLeft: '4px solid var(--accent)' }}>
                  <div className="stat-label">💲 Costo Mensual Proyectado</div>
                  <div className="stat-val" style={{ color: 'var(--accent-dark)', fontSize: '1.8rem', fontWeight: 800 }}>
                    {totalProjectedCost > 0 ? `$${Math.round(totalProjectedCost)} USD` : '---'}
                  </div>
                  <div className="stat-desc">Demanda teórica al detal para {peopleCount} personas</div>
                </div>
                
                <div className="stat-card" style={{ borderLeft: '4px solid var(--critical)' }}>
                  <div className="stat-label">🛒 Presupuesto de Compra (Faltante)</div>
                  <div className="stat-val" style={{ color: 'var(--critical)', fontSize: '1.8rem', fontWeight: 800 }}>
                    {totalDeficitCost > 0 ? `$${Math.round(totalDeficitCost)} USD` : '$0 USD'}
                  </div>
                  <div className="stat-desc">Monto para adquirir insumos en déficit crítico</div>
                </div>

                <div className="stat-card" style={{ borderLeft: '4px solid var(--info)' }}>
                  <div className="stat-label">📊 Referencia de Precios Scraper</div>
                  <div className="stat-val" style={{ fontSize: '1.2rem', fontWeight: 700, margin: '8px 0', color: hasPriceInfo ? 'var(--info-text)' : 'var(--text-3)' }}>
                    {hasPriceInfo ? '✅ Precios Sincronizados' : '⏳ Esperando Scraper VPS'}
                  </div>
                  <div className="stat-desc">
                    {hasPriceInfo ? 'Conectado a bases de datos de retail en vivo' : 'Precios de referencia a nivel de almacén'}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="panel" style={{ borderLeft: '4px solid var(--accent)' }}>
            <h3 className="panel-title">📦 Total Consumo Acumulado (30 Días - {peopleCount} personas)</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', marginBottom: 16 }}>
              Esta es la cantidad neta total que requiere el campamento. Los promedios diarios son valores de referencia matemática, pero el despacho físico debe ser escalonado.
            </p>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Insumo</th>
                    <th>Tipo</th>
                    <th>Peso Total</th>
                    <th>Demanda (30 Días)</th>
                    <th>Stock Actual</th>
                    <th>Precio Ref.</th>
                    <th>Subtotal</th>
                    <th>Estado / Compra</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(monthlyTotals).map(([name, grams]) => {
                    const factor = gpu[name] || 1000;
                    const equiv = Math.ceil(grams / factor);
                    const unitLabel = units[name] || 'unidades';
                    const perishable = isPerishable(name);

                    // Cruce de datos con inventario real
                    const invItem = inventory.find(i => norm(i.name) === norm(name));
                    const stockVal = invItem ? Math.round(Number(invItem.stock) || 0) : 0;
                    const diff = stockVal - equiv;
                    const deficit = diff < 0 ? Math.abs(diff) : 0;

                    const price = invItem ? (Number(invItem.price_usd || invItem.unitCost) || 0) : 0;
                    const subtotal = equiv * price;

                    let statusBadge = '🟢 Abastecido';
                    let statusClass = 'adquirido';
                    if (diff < 0) {
                      statusBadge = `🔴 Faltan ${deficit} ${unitLabel.split(' ')[0]}`;
                      statusClass = 'critico';
                    } else if (diff > 0) {
                      statusBadge = `🟡 Excedente +${diff} ${unitLabel.split(' ')[0]}`;
                      statusClass = 'pendiente';
                    }

                    return (
                      <tr key={name} style={{ background: diff < 0 ? 'rgba(239,68,68,0.04)' : 'transparent' }}>
                        <td style={{ fontWeight: 600 }}>{name}</td>
                        <td>
                          <span className={`badge ${perishable ? 'critico' : 'adquirido'}`} style={{ textTransform: 'none', fontSize: '0.7rem' }}>
                            {perishable ? '🍊 Perecedero' : '🌾 No Perecedero'}
                          </span>
                        </td>
                        <td>{Math.round(grams / 1000)} kg</td>
                        <td style={{ fontWeight: 700 }}>{equiv} {unitLabel.split(' ')[0]}</td>
                        <td style={{ fontWeight: 600, color: stockVal > 0 ? 'var(--text-1)' : 'var(--text-3)' }}>{stockVal} {unitLabel.split(' ')[0]}</td>
                        <td style={{ fontWeight: 600 }}>{price > 0 ? `$${price.toFixed(2)}` : '---'}</td>
                        <td style={{ fontWeight: 700, color: subtotal > 0 ? 'var(--text-1)' : 'var(--text-3)' }}>{subtotal > 0 ? `$${Math.round(subtotal)}` : '---'}</td>
                        <td>
                          <span className={`badge ${statusClass}`} style={{ textTransform: 'none', fontSize: '0.75rem', fontWeight: 700 }}>
                            {statusBadge}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Batches Semanales */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
            {Object.entries(dispatchBatches).map(([key, batch]) => (
              <div key={key} className="panel" style={batch.isInitial ? { borderColor: 'var(--accent-border)' } : { borderTop: '4px solid var(--info)' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-1)', fontWeight: 800 }}>
                  {batch.isInitial ? '🚀' : '🚚'} {batch.label}
                </h4>
                {batch.isInitial && (
                  <div style={{ fontSize: '0.72rem', background: 'rgba(0,114,188,0.06)', padding: '6px 10px', borderRadius: 6, color: 'var(--info-text)', marginBottom: 12 }}>
                    <b>Información Logística:</b> Este despacho incluye el **100% de los insumos secos** del mes más la comida fresca de los primeros 7 días.
                  </div>
                )}
                <div style={{ maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
                  {Object.entries(batch.items).map(([name, grams]) => {
                    const factor = gpu[name] || 1000;
                    const equiv = Math.ceil(grams / factor);
                    const unitLabel = units[name] || 'unidades';

                    return (
                      <div key={name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem' }}>
                        <span>{name}</span>
                        <b style={{ color: 'var(--text-1)' }}>{equiv} {unitLabel.split(' ')[0]}</b>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== VISTA DE CADUCIDAD ===== */}
      {activeTab === 'caducidad' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel" style={{ borderLeft: '4px solid var(--critical)' }}>
            <h3 className="panel-title">🛡️ Protocolos de Conservación y Caducidad de Alimentos</h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-2)', marginBottom: 20 }}>
              Reglas críticas de almacenamiento en el campamento para evitar intoxicaciones y pérdidas de alimentos perecederos.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
              {SHELF_LIFE_INFO.map((s, index) => {
                let badgeClass = 'adquirido';
                if (s.type === 'Perecedero Crítico') badgeClass = 'critico';
                else if (s.type === 'Perecedero Moderado') badgeClass = 'pendiente';

                return (
                  <div key={index} className="stat-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <b style={{ fontSize: '0.94rem' }}>{s.item}</b>
                      <span className={`badge ${badgeClass}`} style={{ fontSize: '0.66rem', textTransform: 'none' }}>{s.type}</span>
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
        </div>
      )}

      {/* ===== VISTA DE CALENDARIO ===== */}
      {activeTab === 'calendario' && (
        <div className="panel">
          <h3 className="panel-title">🍽️ Calendario de Menús para 30 Días</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-2)', marginBottom: 20 }}>
            El planificador alterna la **Semana A** y la **Semana B** para asegurar el equilibrio de nutrientes sin fatiga de menú.
          </p>
          <div className="table-wrap" style={{ maxHeight: 500, overflowY: 'auto' }}>
            <table className="data">
              <thead>
                <tr><th>Día</th><th>Semana</th><th>Día de Semana</th><th>Desayuno</th><th>Almuerzo</th><th>Cena</th><th>Bebida Acompañante</th></tr>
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
                      <td>🥤 Jugo de Fruta + ☕ Café</td>
                    </tr>
                  ))
                ) : (
                  MENU_30_DAYS.map((d) => {
                    const getRecipeName = (id) => {
                      if (!id) return '';
                      if (Array.isArray(id)) {
                        return id.map(rId => recipes.find(r => r.id === rId)?.name || rId).join(' + ');
                      }
                      return recipes.find(r => r.id === id)?.name || id;
                    };

                    return (
                      <tr key={d.day} style={d.week % 2 === 0 ? { background: 'var(--card-2)' } : {}}>
                        <td style={{ fontWeight: 700 }}>Día {d.day}</td>
                        <td>Semana {d.week === 5 ? 'Cierre' : d.week}</td>
                        <td>{d.name}</td>
                        <td>🍳 {getRecipeName(d.meals.breakfast)}</td>
                        <td>🍲 {getRecipeName(d.meals.lunch)}</td>
                        <td>🌙 {getRecipeName(d.meals.dinner)}</td>
                        <td>🥤 {getRecipeName(d.meals.drink)} + ☕ {getRecipeName(d.meals.cafe)}</td>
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
