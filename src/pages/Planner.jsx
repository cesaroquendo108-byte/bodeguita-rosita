import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { DAYS, MEALS } from '../data/mockData';

export default function Planner() {
  const { planner, setMeal, verifyWeeklySupply, createRequirementsFromReport, demographics, can, plannerLocked, togglePlannerLock, plannerEditable, role, recipes, addRecipe, inventory, supplyDuration, kitchenPlan30, importEconomicMenu } = useArocha();
  const [editingCell, setEditingCell] = useState(null);
  const [report, setReport] = useState(null);
  const [generated, setGenerated] = useState(0);
  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [recipeIngredients, setRecipeIngredients] = useState([{ name: '', grams: 50 }]);
  const [showSupply, setShowSupply] = useState(false);

  const handleCreateRecipe = (e) => {
    e.preventDefault();
    if (!recipeName.trim()) return;
    const cleanIngredients = recipeIngredients
      .map((i) => ({ name: i.name.trim(), grams: Number(i.grams) || 0 }))
      .filter((i) => i.name && i.grams > 0);
    if (cleanIngredients.length === 0) return;
    addRecipe({ name: recipeName.trim(), ingredients: cleanIngredients });
    setRecipeName('');
    setRecipeIngredients([{ name: '', grams: 50 }]);
    setShowRecipeForm(false);
  };

  const getRecipeCost = (recipe) => {
    let cost = 0;
    recipe.ingredients.forEach((ing) => {
      const item = inventory.find((i) => i.name.toLowerCase().trim() === ing.name.toLowerCase().trim());
      if (item && Number(item.unitCost) > 0 && Number(item.gramsPerUnit) > 0) {
        cost += (Number(item.unitCost) / Number(item.gramsPerUnit)) * ing.grams;
      }
    });
    return cost;
  };

  const generateRequirements = () => {
    const created = createRequirementsFromReport(report);
    setGenerated(created);
  };

  const totalPeople = Math.max(1, demographics.total);
  const recipeById = (id) => recipes.find((r) => r.id === id);

  const pickRecipe = (recipeId) => {
    setMeal(editingCell.day, editingCell.meal, recipeId);
    setEditingCell(null);
    setReport(null);
  };

  const runVerify = () => { setReport(verifyWeeklySupply()); setGenerated(0); };

  const sd = supplyDuration;
  const catIcons = {
    'Alimentos': '🥫', 'Proteínas y Lácteos': '🥩', 'Hortalizas y Verduras': '🥔',
    'Víveres Secos': '🍚', 'Salsas': '🥫', 'Bebidas': '🥤', 'Agua': '💧', 'Comida preparada': '🍲'
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🍽️ Planificador de Alimentos</h1>
          <p className="page-sub">
            Recetas para <b style={{ color: 'var(--accent)' }}>{demographics.presentCount} persona(s) presentes</b>. {plannerLocked && <span className="badge critico" style={{ textTransform: 'none' }}>🔒 Menú aprobado — solo un Admin lo modifica</span>}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {plannerEditable && kitchenPlan30 && (
            <button
              className="btn-ghost"
              title="Llena la semana con los 7 primeros días del plan económico del recetario (gramos por persona ya calculados con mermas)"
              onClick={() => {
                if (!window.confirm('Esto reemplaza el menú semanal actual con el menú ECONÓMICO del recetario profesional (7 días). ¿Continuar?')) return;
                const res = importEconomicMenu();
                if (res.ok) { setReport(null); window.alert(`✅ Menú económico cargado: ${res.count} comidas de la semana rematcheadas con el recetario real.`); }
                else window.alert(`⚠️ ${res.error}`);
              }}
            >💰 Usar menú económico (recetario)</button>
          )}
          {role === 'admin' && (
            <button className="btn-ghost" onClick={togglePlannerLock}>{plannerLocked ? '🔓 Desbloquear menú' : '🔒 Aprobar y bloquear menú'}</button>
          )}
          <button className="btn-primary" onClick={() => setShowSupply(!showSupply)}>
            {showSupply ? '✕ Cerrar cálculo' : '📊 Calcular Días de Abastecimiento'}
          </button>
          <button className="btn-primary" onClick={runVerify}>🔎 Verificar Abastecimiento Semanal</button>
        </div>
      </div>

      {/* ===== CALCULADORA DE DURACIÓN DE ABASTECIMIENTO ===== */}
      {showSupply && sd && (
        <div className="panel" style={{ borderLeft: `4px solid ${sd.overallDays <= 3 ? 'var(--critical)' : sd.overallDays <= 7 ? '#f59e0b' : 'var(--ok)'}` }}>
          <h3 className="panel-title">📊 Duración Estimada del Abastecimiento — {sd.people} personas × {sd.mealsPerDay} comidas/día</h3>

          {/* Hero card */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 20, marginTop: 12
          }}>
            <div style={{
              background: sd.overallDays <= 3 ? 'rgba(239,68,68,0.15)' : sd.overallDays <= 7 ? 'rgba(245,158,11,0.15)' : 'rgba(34,197,94,0.15)',
              borderRadius: 12, padding: '20px 24px', textAlign: 'center'
            }}>
              <div style={{ fontSize: '2.4rem', fontWeight: 800, color: sd.overallDays <= 3 ? 'var(--critical)' : sd.overallDays <= 7 ? '#f59e0b' : 'var(--ok)' }}>
                {sd.overallDays} días
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: 4 }}>
                Duración mínima global
              </div>
              {sd.bottleneck && (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-3)', marginTop: 6 }}>
                  ⚠ Cuello de botella: <b>{sd.bottleneck.name}</b> ({sd.bottleneck.stock} {sd.bottleneck.unit})
                </div>
              )}
            </div>

            {sd.categoryDays.slice(0, 3).map(cat => (
              <div key={cat.category} style={{
                background: cat.minDays <= 3 ? 'rgba(239,68,68,0.1)' : cat.minDays <= 7 ? 'rgba(245,158,11,0.1)' : 'rgba(34,197,94,0.08)',
                borderRadius: 12, padding: '16px 20px', textAlign: 'center'
              }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color: cat.minDays <= 3 ? 'var(--critical)' : cat.minDays <= 7 ? '#f59e0b' : 'var(--ok)' }}>
                  {catIcons[cat.category] || '📦'} {cat.minDays} días
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginTop: 4 }}>{cat.category}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 2 }}>
                  {cat.items.length} ítems · mín: {cat.items[0]?.name.split(' ')[0]}
                </div>
              </div>
            ))}
          </div>

          {/* Tabla detallada por categoría */}
          {sd.categoryDays.map(cat => (
            <details key={cat.category} style={{ marginBottom: 8 }} open={cat.minDays <= 7}>
              <summary style={{
                cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem', padding: '8px 12px', borderRadius: 8,
                background: cat.minDays <= 3 ? 'rgba(239,68,68,0.08)' : cat.minDays <= 7 ? 'rgba(245,158,11,0.08)' : 'rgba(34,197,94,0.05)',
                color: cat.minDays <= 3 ? 'var(--critical)' : cat.minDays <= 7 ? '#f59e0b' : 'var(--ok)'
              }}>
                {catIcons[cat.category] || '📦'} {cat.category} — mínimo {cat.minDays} día(s)
              </summary>
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table className="data" style={{ fontSize: '0.82rem' }}>
                  <thead>
                    <tr>
                      <th>Insumo</th>
                      <th>Stock Actual</th>
                      <th>Consumo/día</th>
                      <th>Días de Abast.</th>
                      <th>Demanda (30 Días)</th>
                      <th>Faltante (30 Días)</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cat.items.map(item => {
                      const requiredUnits = Math.ceil((item.dailyConsumptionGrams * 30) / (item.gpu || 1000));
                      const stockVal = Math.round(item.stock);
                      const diff = stockVal - requiredUnits;
                      const deficit = diff < 0 ? Math.abs(diff) : 0;

                      return (
                        <tr key={item.name} style={{ background: item.critical ? 'rgba(239,68,68,0.06)' : item.warning ? 'rgba(245,158,11,0.06)' : 'transparent' }}>
                          <td style={{ fontWeight: 600 }}>{item.name}</td>
                          <td style={{ fontWeight: 600 }}>{stockVal} {item.unit}</td>
                          <td>{(item.dailyConsumptionGrams / 1000).toFixed(2)} kg/día</td>
                          <td style={{ fontWeight: 800, color: item.critical ? 'var(--critical)' : item.warning ? '#f59e0b' : 'var(--ok)' }}>
                            {item.days} día(s)
                          </td>
                          <td>{requiredUnits} {item.unit}</td>
                          <td>
                            {diff < 0 ? (
                              <span className="badge critico" style={{ textTransform: 'none', fontWeight: 700 }}>
                                🔴 Faltan {deficit} {item.unit}
                              </span>
                            ) : (
                              <span className="badge adquirido" style={{ textTransform: 'none' }}>
                                🟢 Cubierto
                              </span>
                            )}
                          </td>
                          <td>
                            {item.critical && <span className="badge critico">🚨 CRÍTICO</span>}
                            {item.warning && <span className="badge pendiente">⚠ BAJO</span>}
                            {!item.critical && !item.warning && <span className="badge adquirido">✅ OK</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          ))}

          <p style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 14, fontStyle: 'italic' }}>
            * Cálculos basados en consumo promedio por persona derivado de las recetas cargadas, ajustado por frecuencia de uso diario. Solo incluye ítems con peso por unidad (gpu) configurado.
          </p>
        </div>
      )}

      {report && (
        <div className="panel verify-result">
          <h3 className="panel-title">Abastecimiento para la semana ({totalPeople} personas por comida)</h3>
          {report.length === 0 ? (
            <p className="empty-state">No hay recetas planificadas esta semana.</p>
          ) : (
            <>
              {report.map((r) => (
                <div className={`verify-row ${r.ok ? 'ok' : 'fail'}`} key={r.name}>
                  <span>{r.ok ? '✅' : '🚨'}</span>
                  <span className="name">{r.name}</span>
                  <span className="detail">
                    demanda semanal {(r.grams / 1000).toFixed(2)} kg
                    {r.unitsNeeded !== null && ` (≈ ${r.unitsNeeded} ${r.unit || 'unidades'})`}
                    {' · '}en stock {r.inInventory ? `${r.stock} ${r.unit}` : 'NO REGISTRADO en inventario'}
                  </span>
                  {!r.ok && r.missingUnits !== null && <span className="missing">faltan {r.missingUnits} {r.unit}</span>}
                  {!r.ok && !r.inInventory && <span className="missing">registrar y comprar</span>}
                </div>
              ))}
              {report.some((r) => !r.ok) && (
                <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <p style={{ color: 'var(--critical)', fontSize: '0.84rem', flex: 1, minWidth: 220 }}>
                    ⚠ Con el stock actual NO se llega al fin de semana. Adquiere los faltantes o ajusta el menú.
                  </p>
                  {can('add') && (
                    generated > 0 ? (
                      <span className="badge adquirido" style={{ textTransform: 'none', padding: '8px 14px' }}>
                        ✓ {generated} requerimiento(s) agregados con éxito
                      </span>
                    ) : (
                      <button className="btn-primary" onClick={generateRequirements}>
                        🛒 Generar Requerimientos Faltantes
                      </button>
                    )
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="panel">
        <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 8, flexWrap: 'wrap' }}>
          <span>📖 Recetas de contingencia (por persona)</span>
          {can('add') && (
            <button className="btn-primary btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setShowRecipeForm(!showRecipeForm)}>
              {showRecipeForm ? '✕ Cerrar' : '+ Nueva receta'}
            </button>
          )}
        </h3>

        {showRecipeForm && can('add') && (
          <div style={{ marginTop: 14, marginBottom: 14, borderBottom: '1px solid var(--border)', paddingBottom: 20 }}>
            <form onSubmit={handleCreateRecipe}>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Nombre de la receta</label>
                <input value={recipeName} onChange={(e) => setRecipeName(e.target.value)} placeholder="Ej: Arroz con carne desmechada" required />
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-2)', display: 'block', marginBottom: 6 }}>Ingredientes (por persona)</label>
                {recipeIngredients.map((ing, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                    <input
                      style={{ flex: 1, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '8px 12px' }}
                      value={ing.name}
                      onChange={(e) => {
                        const next = [...recipeIngredients];
                        next[idx].name = e.target.value;
                        setRecipeIngredients(next);
                      }}
                      placeholder="Nombre del ingrediente (ej: Arroz 1kg)"
                      required
                    />
                    <input
                      type="number"
                      style={{ width: 100, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '8px 12px' }}
                      value={ing.grams}
                      onChange={(e) => {
                        const next = [...recipeIngredients];
                        next[idx].grams = e.target.value;
                        setRecipeIngredients(next);
                      }}
                      placeholder="Gramos"
                      min="1"
                      required
                    />
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-3)' }}>gramos</span>
                    {recipeIngredients.length > 1 && (
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ color: 'var(--critical)', minHeight: 38, padding: '0 8px' }}
                        onClick={() => setRecipeIngredients(recipeIngredients.filter((_, i) => i !== idx))}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  style={{ marginTop: 6 }}
                  onClick={() => setRecipeIngredients([...recipeIngredients, { name: '', grams: 50 }])}
                >
                  ➕ Añadir ingrediente
                </button>
              </div>
              <button type="submit" className="btn-primary">Guardar Receta</button>
            </form>
          </div>
        )}

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Receta</th>
                <th>Ingredientes por porción</th>
                <th>Costo / ración</th>
                <th>Costo total ({totalPeople} p.)</th>
              </tr>
            </thead>
            <tbody>
              {recipes.map((r) => {
                const cost = getRecipeCost(r);
                return (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.name}</td>
                    <td style={{ color: 'var(--text-2)', fontSize: '0.82rem' }}>
                      {r.ingredients.map((i) => `${i.name} (${i.grams}g)`).join(' · ')}
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--info)' }}>
                      {cost > 0 ? `$${cost.toFixed(2)}` : '—'}
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      {cost > 0 ? `$${(cost * totalPeople).toFixed(2)}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="planner-grid">
        {DAYS.map((day) => (
          <div className="planner-day" key={day}>
            <h4>{day}</h4>
            {MEALS.map((meal) => {
              const cell = planner[`${day}|${meal}`];
              const recipe = cell ? recipeById(cell.recipeId) : null;
              return (
                <div
                  key={meal}
                  className={`meal-cell ${recipe ? '' : 'empty'}`}
                  onClick={() => plannerEditable && setEditingCell({ day, meal })}
                  role="button"
                >
                  <div className="meal-lbl">{meal}</div>
                  <div className="menu">{recipe ? recipe.name : 'Sin planificar'}</div>
                  {recipe && (
                    <div className="ing">
                      <div>🧺 {recipe.ingredients.map((i) => `${i.name.split(' ')[0]} ${i.grams * totalPeople}g`).join(', ')}</div>
                      {(() => {
                        const cost = getRecipeCost(recipe);
                        return cost > 0 ? (
                          <div style={{ color: 'var(--accent)', fontWeight: 600, marginTop: 4, fontSize: '0.74rem' }}>
                            Costo: ${(cost * totalPeople).toFixed(2)} USD
                          </div>
                        ) : null;
                      })()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {editingCell && (
        <div className="modal-overlay" onClick={() => setEditingCell(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setEditingCell(null)}>✕</button>
            <h3>{editingCell.day} · {editingCell.meal}</h3>
            <p style={{ color: 'var(--text-2)', fontSize: '0.84rem', marginBottom: 14 }}>
              Elige una receta — el sistema multiplica los ingredientes por las {totalPeople} persona(s) del censo.
            </p>
            {recipes.map((r) => {
              const cost = getRecipeCost(r);
              return (
                <button
                  key={r.id}
                  className="btn-ghost"
                  style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 8 }}
                  onClick={() => pickRecipe(r.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b>{r.name}</b>
                    {cost > 0 && <span style={{ color: 'var(--info)', fontSize: '0.82rem', fontWeight: 600 }}>${(cost * totalPeople).toFixed(2)} USD</span>}
                  </div>
                  <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 3 }}>
                    {r.ingredients.map((i) => `${i.name} ${i.grams * totalPeople}g`).join(' · ')}
                    {cost > 0 && ` · ($${cost.toFixed(2)} p/p)`}
                  </span>
                </button>
              );
            })}
            <button className="btn-ghost" style={{ width: '100%', color: 'var(--critical)' }} onClick={() => pickRecipe(null)}>
              Vaciar celda
            </button>
          </div>
        </div>
      )}
    </>
  );
}
