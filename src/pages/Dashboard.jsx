import { useArocha } from '../context/ArochaContext';
import { CATEGORIES, RECIPES } from '../data/mockData';

export default function Dashboard() {
  const { org, stats, inventory, requirements, planner, demographics, navigate, role } = useArocha();

  const lowItems = inventory.filter((i) => Number(i.stock) < Number(i.goal) * 0.25);
  const criticalReqs = requirements.filter((r) => r.urgency === 'Crítico' && r.status !== 'Adquirido');
  const catIcon = (cat) => (CATEGORIES.find((c) => c.id === cat) || { icon: '📦' }).icon;
  const roleLabel = { owner: '👑 Dueña', editor: '✏️ Editor', guest: '👁 Invitado' }[role];

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Tablero General</h1>
          <div className="org-chip">
            🏫 <b>{org.name}</b> · {org.location} {org.verified && <span className="ver">· ✓ Verificado</span>} · {roleLabel}
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card" onClick={() => navigate('census')} style={{ cursor: 'pointer' }}>
          <span className="ico">🧑‍🤝‍🧑</span>
          <div className="num">{stats.people}</div>
          <div className="lbl">Damnificados en el censo</div>
          <div className="extra">🧒 {demographics.kids} niños · 🚑 {stats.medicalAlerts} alertas médicas</div>
        </div>
        <div className="stat-card" onClick={() => navigate('wallet')} style={{ cursor: 'pointer' }}>
          <span className="ico">💰</span>
          <div className={`num ${stats.walletUsd < 0 ? 'neg' : ''}`}>${stats.walletUsd.toFixed(2)}</div>
          <div className="lbl">Saldo de Billetera (USD)</div>
          <div className="extra">
            {stats.donationGap > 0
              ? <span style={{ color: 'var(--critical)' }}>déficit de donación: ${stats.donationGap.toFixed(2)}</span>
              : 'déficit de insumos cubierto ✓'}
          </div>
        </div>
        <div className="stat-card" onClick={() => navigate('inventory')} style={{ cursor: 'pointer' }}>
          <span className="ico">📦</span>
          <div className="num">{stats.stockItems}</div>
          <div className="lbl">Stock en Almacén</div>
          <div className="extra">{stats.lowStock} insumo(s) en nivel crítico · {stats.criticalPending} req. críticos</div>
        </div>
        <div className="stat-card" onClick={() => navigate('planner')} style={{ cursor: 'pointer' }}>
          <span className="ico">🍽️</span>
          <div className="num">{stats.plannedMeals}<span style={{ fontSize: '1rem', color: 'var(--text-3)' }}>/{stats.totalSlots}</span></div>
          <div className="lbl">Planificación Semanal</div>
          <div className="extra">{stats.activities} actividad(es) recreativa(s)</div>
        </div>
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3 className="panel-title">🚨 Stock crítico</h3>
          {lowItems.length === 0 ? (
            <p className="empty-state">Sin alertas de desabastecimiento. 👌</p>
          ) : (
            lowItems.slice(0, 6).map((i) => (
              <div className="verify-row fail" key={i.id}>
                <span>{catIcon(i.category)}</span>
                <span className="name">{i.name}</span>
                <span className="detail">{i.stock} / {i.goal} {i.unit}</span>
                <span className="missing">faltan {i.goal - i.stock}</span>
              </div>
            ))
          )}
        </div>

        <div className="panel">
          <h3 className="panel-title">🚑 Alertas médicas del censo</h3>
          {demographics.medicalAlerts.length === 0 ? (
            <p className="empty-state">Nadie requiere medicación específica.</p>
          ) : (
            demographics.medicalAlerts.slice(0, 6).map((p) => (
              <div className="verify-row fail" key={p.id}>
                <span className="name">{p.name} ({p.age})</span>
                <span className="detail">{p.condition}</span>
                <span className="missing">💊 {p.medication}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3 className="panel-title">📋 Requerimientos críticos</h3>
          {criticalReqs.length === 0 ? (
            <p className="empty-state">No hay requerimientos críticos pendientes.</p>
          ) : (
            criticalReqs.map((r) => (
              <div className="verify-row fail" key={r.id}>
                <span className="name">{r.item}</span>
                <span className="detail">{r.qty} und · ${r.cost} · {r.parish}</span>
                <span className={`badge ${r.status === 'En camino' ? 'encamino' : 'pendiente'}`}>{r.status}</span>
              </div>
            ))
          )}
        </div>

        <div className="panel">
          <h3 className="panel-title">🍽️ Próximas comidas</h3>
          {Object.keys(planner).length === 0 ? (
            <p className="empty-state">Sin comidas planificadas.</p>
          ) : (
            Object.entries(planner).slice(0, 5).map(([key, cell]) => {
              const [day, meal] = key.split('|');
              const recipe = RECIPES.find((r) => r.id === cell.recipeId);
              return (
                <div className="verify-row ok" key={key}>
                  <span className="name">{day} · {meal}</span>
                  <span className="detail">{recipe ? recipe.name : '—'}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
