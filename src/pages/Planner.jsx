import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { DAYS, MEALS } from '../data/mockData';

export default function Planner() {
  const { planner, setMeal, verifyStock } = useArocha();
  const [editingCell, setEditingCell] = useState(null); // { day, meal }
  const [menu, setMenu] = useState('');
  const [ingredients, setIngredients] = useState([{ name: '', qty: 1 }]);
  const [report, setReport] = useState(null);

  const openCell = (day, meal) => {
    const cell = planner[`${day}|${meal}`];
    setMenu(cell ? cell.menu : '');
    setIngredients(cell && cell.ingredients?.length ? cell.ingredients.map((i) => ({ ...i })) : [{ name: '', qty: 1 }]);
    setEditingCell({ day, meal });
  };

  const saveCell = (e) => {
    e.preventDefault();
    const ings = ingredients.filter((i) => i.name.trim()).map((i) => ({ name: i.name.trim(), qty: Number(i.qty) || 1 }));
    setMeal(editingCell.day, editingCell.meal, menu.trim() ? { menu: menu.trim(), ingredients: ings } : null);
    setEditingCell(null);
    setReport(null);
  };

  const clearCell = () => {
    setMeal(editingCell.day, editingCell.meal, null);
    setEditingCell(null);
    setReport(null);
  };

  const runVerify = () => setReport(verifyStock());

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🍽️ Planificador de Alimentos</h1>
          <p className="page-sub">Menú semanal del refugio con verificación contra el stock físico.</p>
        </div>
        <button className="btn-primary" onClick={runVerify}>🔎 Verificar Stock</button>
      </div>

      {report && (
        <div className="panel verify-result">
          <h3 className="panel-title">Resultado de la verificación</h3>
          {report.length === 0 ? (
            <p className="empty-state">No hay ingredientes planificados esta semana.</p>
          ) : (
            report.map((r) => (
              <div className={`verify-row ${r.ok ? 'ok' : 'fail'}`} key={r.name}>
                <span>{r.ok ? '✅' : '🚨'}</span>
                <span className="name">{r.name}</span>
                <span className="detail">
                  requiere {r.required} · en stock {r.inInventory ? `${r.stock} ${r.unit}` : 'NO REGISTRADO en inventario'}
                </span>
                {!r.ok && <span className="missing">faltan {r.missing}</span>}
              </div>
            ))
          )}
        </div>
      )}

      <div className="planner-grid">
        {DAYS.map((day) => (
          <div className="planner-day" key={day}>
            <h4>{day}</h4>
            {MEALS.map((meal) => {
              const cell = planner[`${day}|${meal}`];
              return (
                <div
                  key={meal}
                  className={`meal-cell ${cell ? '' : 'empty'}`}
                  onClick={() => openCell(day, meal)}
                  role="button"
                >
                  <div className="meal-lbl">{meal}</div>
                  <div className="menu">{cell ? cell.menu : 'Sin planificar'}</div>
                  {cell && cell.ingredients?.length > 0 && (
                    <div className="ing">🧺 {cell.ingredients.map((i) => `${i.name} ×${i.qty}`).join(', ')}</div>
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
            <form onSubmit={saveCell}>
              <div className="field">
                <label>Menú planificado</label>
                <input value={menu} onChange={(e) => setMenu(e.target.value)} placeholder='Ej: "Arroz con lentejas"' autoFocus />
              </div>
              <div className="field">
                <label>Ingredientes del inventario (nombre y cantidad)</label>
                {ingredients.map((ing, idx) => (
                  <div className="ing-row" key={idx}>
                    <input
                      value={ing.name}
                      placeholder="Ej: Arroz 1kg"
                      onChange={(e) => setIngredients(ingredients.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                    />
                    <input
                      className="qty"
                      type="number" min="1"
                      value={ing.qty}
                      onChange={(e) => setIngredients(ingredients.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))}
                    />
                    <button type="button" className="btn-sm btn-delete" onClick={() => setIngredients(ingredients.filter((_, i) => i !== idx))}>✕</button>
                  </div>
                ))}
                <button type="button" className="btn-ghost btn-sm" onClick={() => setIngredients([...ingredients, { name: '', qty: 1 }])}>
                  + Agregar ingrediente
                </button>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>Guardar</button>
                <button type="button" className="btn-ghost" onClick={clearCell}>Vaciar celda</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
