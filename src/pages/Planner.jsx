import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { DAYS, MEALS } from '../data/mockData';

export default function Planner() {
  const { planner, setMeal, verifyWeeklySupply, createRequirementsFromReport, demographics, can, plannerLocked, togglePlannerLock, plannerEditable, role, recipes, addRecipe, inventory } = useArocha();
  const [editingCell, setEditingCell] = useState(null); // { day, meal }
  const [report, setReport] = useState(null);
  const [generated, setGenerated] = useState(0);
  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [recipeIngredients, setRecipeIngredients] = useState([{ name: '', grams: 50 }]);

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
          {role === 'admin' && (
            <button className="btn-ghost" onClick={togglePlannerLock}>{plannerLocked ? '🔓 Desbloquear menú' : '🔒 Aprobar y bloquear menú'}</button>
          )}
          <button className="btn-primary" onClick={runVerify}>🔎 Verificar Abastecimiento Semanal</button>
        </div>
      </div>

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
