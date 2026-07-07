import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';
import { CATEGORIES } from '../data/mockData';

export default function Dashboard() {
  const { org, stats, inventory, requirements, planner, demographics, navigate, role, rates, expiringItems, buildWhatsAppReport, recipes, treasury } = useArocha();
  const [copied, setCopied] = useState(false);

  const lowItems = inventory.filter((i) => Number(i.stock) < Number(i.goal) * 0.25);
  const criticalReqs = requirements.filter((r) => r.urgency === 'Crítico' && r.status !== 'Adquirido');
  const catIcon = (cat) => (CATEGORIES.find((c) => c.id === cat) || { icon: '📦' }).icon;
  const roleLabel = { admin: '👑 Administrador', collaborator: '✏️ Colaborador', regular: '👁️ Regular' }[role];
  const fmt = (n) => Number(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildWhatsAppReport());
      setCopied(true);
      setTimeout(() => setCopied(false), 3500);
    } catch {
      window.prompt('Copia el reporte manualmente:', buildWhatsAppReport());
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Tablero General</h1>
          <div className="org-chip">
            🏫 <b>{org.name}</b> · {org.location} {org.verified && <span className="ver">· ✓ Verificado</span>} · {roleLabel}
          </div>
          {rates?.rate && (
            <div className="org-chip" style={{ marginLeft: 8 }}>
              💱 Tasa BCV: <b>Bs. {fmt(rates.rate)}</b> / USD
              <span style={{ color: 'var(--text-3)', fontSize: '0.72rem' }}> ({rates.date})</span>
            </div>
          )}
        </div>
        <button className="btn-primary" onClick={copyReport}>
          {copied ? '✓ Reporte copiado, listo para WhatsApp' : '📋 Copiar Reporte WhatsApp'}
        </button>
      </div>

      {/* Banner de Asistencia Psicológica */}
      <div className="panel" style={{
        background: 'rgba(251, 158, 29, 0.08)',
        borderLeft: '4px solid var(--accent)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '16px 20px',
        marginBottom: 20,
        borderRadius: 12,
        flexWrap: 'wrap',
        gap: 12
      }}>
        <div style={{ flex: 1, minWidth: 280 }}>
          <h4 style={{ margin: 0, fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-1)' }}>
            🧠 Apoyo Psicológico y Salud Mental Activo
          </h4>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-2)' }}>
            Damnificados del terremoto sufren pérdidas severas. Canaliza ayuda emocional o contacta a los especialistas de guardia.
          </p>
        </div>
        <button className="btn-primary" onClick={() => navigate('psicologia')} style={{ marginTop: 0 }}>
          🧠 Asistencia Psicológica
        </button>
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
          <div className="extra" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span>
              {stats.donationGap > 0
                ? <span style={{ color: 'var(--critical)' }}>déficit de donación: ${stats.donationGap.toFixed(2)}</span>
                : 'déficit de insumos cubierto ✓'}
            </span>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>
              Costo Per Cápita: ${treasury.budgetPerCapita.toFixed(2)} / mes · ${treasury.budgetPerCapitaAnnual.toFixed(2)} / año
            </span>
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
        <div className="stat-card" onClick={() => navigate('psicologia')} style={{ cursor: 'pointer' }}>
          <span className="ico">🧠</span>
          <div className="num" style={{ color: stats.psyActiveCrisis > 0 ? 'var(--critical)' : 'var(--accent)' }}>
            {stats.psyResolutionRate.toFixed(0)}%
          </div>
          <div className="lbl">Resolución de Apoyo Emocional</div>
          <div className="extra">
            🚨 {stats.psyActiveCrisis} crisis activas · {stats.psyAcutePct.toFixed(0)}% incidencia aguda
          </div>
        </div>
      </div>

      {expiringItems.length > 0 && (
        <div className="panel" style={{ borderColor: 'var(--medium-border)' }}>
          <h3 className="panel-title">⚠️ Insumos próximos a vencer (15 días)</h3>
          {expiringItems.map((i) => (
            <div className={`verify-row ${i.expired ? 'fail' : ''}`} key={i.id} style={!i.expired ? { borderColor: 'var(--medium-border)', background: 'var(--medium-bg)' } : {}}>
              <span>{catIcon(i.category)}</span>
              <span className="name">{i.name}</span>
              <span className="detail">{i.stock} {i.unit} en almacén</span>
              <span className="missing" style={{ color: i.expired ? 'var(--critical)' : 'var(--medium)' }}>
                {i.expired ? `VENCIDO (${i.expiryDate})` : `vence ${i.expiryDate} · ${i.daysLeft} día(s)`}
              </span>
            </div>
          ))}
          <p style={{ color: 'var(--text-3)', fontSize: '0.78rem', marginTop: 8 }}>
            💡 Prioriza estos insumos en el menú semanal antes de que se pierdan.
          </p>
        </div>
      )}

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
              const recipe = recipes.find((r) => r.id === cell.recipeId);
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
