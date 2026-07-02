import { useArocha } from '../context/ArochaContext';
import { CATEGORIES } from '../data/mockData';

export default function Dashboard() {
  const { org, stats, inventory, requirements, planner, navigate } = useArocha();

  const lowItems = inventory.filter((i) => Number(i.stock) < Number(i.goal) * 0.25);
  const criticalReqs = requirements.filter((r) => r.urgency === 'Crítico' && r.status !== 'Adquirido');
  const catIcon = (cat) => (CATEGORIES.find((c) => c.id === cat) || { icon: '📦' }).icon;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Tablero General</h1>
          <div className="org-chip">
            🏠 <b>{org.name}</b> · {org.location} {org.verified && <span className="ver">· ✓ Verificado</span>}
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card" onClick={() => navigate('wallet')} style={{ cursor: 'pointer' }}>
          <span className="ico">💰</span>
          <div className={`num ${stats.walletUsd < 0 ? 'neg' : ''}`}>${stats.walletUsd.toFixed(2)}</div>
          <div className="lbl">Saldo de Billetera (USD)</div>
          <div className="extra">Bs. {stats.walletBs.toFixed(2)} en caja local</div>
        </div>
        <div className="stat-card" onClick={() => navigate('requirements')} style={{ cursor: 'pointer' }}>
          <span className="ico">🚨</span>
          <div className="num" style={{ color: stats.criticalPending > 0 ? 'var(--critical)' : 'var(--low)' }}>{stats.criticalPending}</div>
          <div className="lbl">Faltantes Críticos</div>
          <div className="extra">requerimientos urgentes sin adquirir</div>
        </div>
        <div className="stat-card" onClick={() => navigate('inventory')} style={{ cursor: 'pointer' }}>
          <span className="ico">📦</span>
          <div className="num">{stats.stockItems}</div>
          <div className="lbl">Stock en Almacén</div>
          <div className="extra">{stats.lowStock} insumo(s) en nivel crítico</div>
        </div>
        <div className="stat-card" onClick={() => navigate('planner')} style={{ cursor: 'pointer' }}>
          <span className="ico">🍽️</span>
          <div className="num">{stats.plannedMeals}<span style={{ fontSize: '1rem', color: 'var(--text-3)' }}>/{stats.totalSlots}</span></div>
          <div className="lbl">Planificación Semanal</div>
          <div className="extra">comidas programadas esta semana</div>
        </div>
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3 className="panel-title">🚨 Stock crítico</h3>
          {lowItems.length === 0 ? (
            <p className="empty-state">Sin alertas de desabastecimiento. 👌</p>
          ) : (
            lowItems.map((i) => (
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
      </div>

      <div className="panel">
        <h3 className="panel-title">🍽️ Próximas comidas planificadas</h3>
        {Object.keys(planner).length === 0 ? (
          <p className="empty-state">Aún no hay comidas planificadas. Ve a «Alimentos» para armar el menú semanal.</p>
        ) : (
          Object.entries(planner).slice(0, 5).map(([key, cell]) => {
            const [day, meal] = key.split('|');
            return (
              <div className="verify-row ok" key={key}>
                <span className="name">{day} · {meal}</span>
                <span className="detail">{cell.menu}</span>
                <span className="detail">{(cell.ingredients || []).length} ingrediente(s)</span>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
