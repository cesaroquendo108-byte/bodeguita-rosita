import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { DAYS, MEALS, RECIPES } from '../data/mockData';

export default function Planner() {
  const { planner, setMeal, verifyWeeklySupply, createRequirementsFromReport, demographics, can, plannerLocked, togglePlannerLock, plannerEditable, role } = useArocha();
  const [editingCell, setEditingCell] = useState(null); // { day, meal }
  const [report, setReport] = useState(null);
  const [generated, setGenerated] = useState(0);

  const generateRequirements = () => {
    const created = createRequirementsFromReport(report);
    setGenerated(created);
  };

  const totalPeople = Math.max(1, demographics.total);
  const recipeById = (id) => RECIPES.find((r) => r.id === id);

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
        <h3 className="panel-title">📖 Recetas de contingencia (por persona)</h3>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Receta</th><th>Ingredientes por porción</th></tr></thead>
            <tbody>
              {RECIPES.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.name}</td>
                  <td style={{ color: 'var(--text-2)', fontSize: '0.82rem' }}>
                    {r.ingredients.map((i) => `${i.name} (${i.grams}g)`).join(' · ')}
                  </td>
                </tr>
              ))}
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
                      🧺 {recipe.ingredients.map((i) => `${i.name.split(' ')[0]} ${i.grams * totalPeople}g`).join(', ')}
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
            {RECIPES.map((r) => (
              <button
                key={r.id}
                className="btn-ghost"
                style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 8 }}
                onClick={() => pickRecipe(r.id)}
              >
                <b>{r.name}</b>
                <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 3 }}>
                  {r.ingredients.map((i) => `${i.name} ${i.grams * totalPeople}g`).join(' · ')}
                </span>
              </button>
            ))}
            <button className="btn-ghost" style={{ width: '100%', color: 'var(--critical)' }} onClick={() => pickRecipe(null)}>
              Vaciar celda
            </button>
          </div>
        </div>
      )}
    </>
  );
}
