import { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, URGENCIES } from '../data/mockData';
import ProgressBar from '../components/ProgressBar';

const EMPTY_FORM = { title: '', goal: 10, category: CATEGORIES[0].id, urgency: 'Media' };

export default function Admin() {
  const {
    session, orgById, needs, donations,
    createNeed, updateNeed, deleteNeed, confirmReception,
    stockAdjustments, adjustStock, navigate,
  } = useApp();
  const [tab, setTab] = useState('needs');
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [invFilter, setInvFilter] = useState('Todas');

  const orgId = session ? session.orgId : null;
  const org = orgId ? orgById(orgId) : null;
  const myNeeds = useMemo(() => needs.filter((n) => n.orgId === orgId), [needs, orgId]);
  const myNeedIds = useMemo(() => new Set(myNeeds.map((n) => n.id)), [myNeeds]);
  const myDonations = useMemo(
    () => donations.filter((d) => myNeedIds.has(d.needId)),
    [donations, myNeedIds],
  );

  // Inventario: recibido confirmado por categoria + ajustes manuales
  const inventory = useMemo(() => {
    const acc = {};
    myNeeds.forEach((n) => {
      if (n.received > 0) acc[n.category] = (acc[n.category] || 0) + n.received;
    });
    Object.entries(stockAdjustments).forEach(([cat, delta]) => {
      acc[cat] = (acc[cat] || 0) + delta;
    });
    return Object.entries(acc)
      .filter(([, qty]) => qty > 0 || true)
      .sort((a, b) => b[1] - a[1]);
  }, [myNeeds, stockAdjustments]);

  if (!session) {
    navigate('login');
    return null;
  }

  const submitNeed = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (editing) {
      updateNeed(editing, { title: form.title, goal: Math.max(1, Number(form.goal) || 1), category: form.category, urgency: form.urgency });
    } else {
      createNeed(session.orgId, form);
    }
    setForm(EMPTY_FORM);
    setEditing(null);
    setShowForm(false);
  };

  const startEdit = (n) => {
    setEditing(n.id);
    setForm({ title: n.title, goal: n.goal, category: n.category, urgency: n.urgency });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const catIcon = (cat) => (CATEGORIES.find((c) => c.id === cat) || { icon: '📦' }).icon;

  return (
    <div className="container admin-panel">
      <div className="admin-head">
        <div>
          <h1>🗂️ Control Interno del Refugio</h1>
          <p className="org-tag">{org ? `${org.name} · ${org.city}, ${org.state}` : ''}</p>
        </div>
        <button className="btn-new" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY_FORM); setTab('needs'); }}>
          {showForm ? '✕ Cerrar' : '+ Nueva necesidad'}
        </button>
      </div>

      <div className="admin-tabs">
        <button className={`admin-tab ${tab === 'needs' ? 'active' : ''}`} onClick={() => setTab('needs')}>
          📋 Necesidades ({myNeeds.length})
        </button>
        <button className={`admin-tab ${tab === 'donations' ? 'active' : ''}`} onClick={() => setTab('donations')}>
          🚚 En camino ({myDonations.filter((d) => d.status === 'transit').length})
        </button>
        <button className={`admin-tab ${tab === 'inventory' ? 'active' : ''}`} onClick={() => setTab('inventory')}>
          📦 Inventario
        </button>
      </div>

      {showForm && (
        <div className="admin-card">
          <form className="admin-form" onSubmit={submitNeed}>
            <div className="field">
              <label>Insumo</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ej: Agua potable 5L" autoFocus />
            </div>
            <div className="field">
              <label>Meta (unidades)</label>
              <input type="number" min="1" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} />
            </div>
            <div className="field">
              <label>Categoría</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c.id}>{c.id}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Urgencia</label>
              <select value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}>
                {URGENCIES.map((u) => <option key={u}>{u}</option>)}
              </select>
            </div>
            <button type="submit" className="btn-new">{editing ? 'Guardar' : 'Crear'}</button>
          </form>
        </div>
      )}

      {tab === 'needs' && (
        myNeeds.length === 0 ? (
          <div className="empty-state"><p>Aún no has publicado necesidades. Usa «+ Nueva necesidad».</p></div>
        ) : (
          myNeeds.map((n) => (
            <div className="admin-card" key={n.id}>
              <div className="admin-row">
                <div className="grow">
                  <div className="admin-need-title">{catIcon(n.category)} {n.title}</div>
                  <div className="admin-need-meta">{n.category} · Urgencia {n.urgency} · Publicado {n.publishedAt}</div>
                  <div style={{ maxWidth: 420, marginTop: 10 }}>
                    <ProgressBar received={n.received} inTransit={n.inTransit} goal={n.goal} />
                  </div>
                </div>
                <button className="btn-sm btn-edit" onClick={() => startEdit(n)}>✏️ Editar</button>
                <button
                  className="btn-sm btn-delete"
                  onClick={() => { if (window.confirm(`¿Eliminar "${n.title}"?`)) deleteNeed(n.id); }}
                >
                  🗑️ Eliminar
                </button>
              </div>
            </div>
          ))
        )
      )}

      {tab === 'donations' && (
        myDonations.length === 0 ? (
          <div className="empty-state"><p>Todavía no hay donaciones comprometidas para tu refugio.</p></div>
        ) : (
          myDonations.map((d) => {
            const need = myNeeds.find((n) => n.id === d.needId);
            return (
              <div className="admin-card" key={d.id}>
                <div className="donation-row">
                  <div className="who">
                    <b>👤 {d.donorName}</b>
                    <span>📞 {d.donorPhone} · {d.date}</span>
                  </div>
                  <div className="what">
                    <b>{d.qty}×</b> {need ? need.title : '(necesidad eliminada)'}
                  </div>
                  {d.status === 'transit' ? (
                    <>
                      <span className="donation-status transit">🚚 En camino</span>
                      <button className="btn-sm btn-confirm" onClick={() => confirmReception(d.id)}>
                        ✓ Confirmar Recepción
                      </button>
                    </>
                  ) : (
                    <span className="donation-status received">✓ Recibido {d.receivedAt || ''}</span>
                  )}
                </div>
              </div>
            );
          })
        )
      )}

      {tab === 'inventory' && (
        <>
          <div className="filter-row2" style={{ marginBottom: 16 }}>
            <span className="filter-lbl">Categoría:</span>
            <select className="select" value={invFilter} onChange={(e) => setInvFilter(e.target.value)}>
              <option>Todas</option>
              {CATEGORIES.map((c) => <option key={c.id}>{c.id}</option>)}
            </select>
          </div>
          <div className="inv-grid">
            {inventory.filter(([cat]) => invFilter === 'Todas' || cat === invFilter).length === 0 ? (
              <div className="empty-state"><p>El almacén está vacío. Confirma recepciones para alimentar el stock.</p></div>
            ) : (
              inventory
                .filter(([cat]) => invFilter === 'Todas' || cat === invFilter)
                .map(([cat, qty]) => (
                  <div className="inv-card" key={cat}>
                    <span className="ico">{catIcon(cat)}</span>
                    <div>
                      <div className="cat">{cat}</div>
                      <div className="sub">confirmado en almacén</div>
                    </div>
                    <span className="qty">{qty}</span>
                    <span className="stock-adjust">
                      <button onClick={() => adjustStock(cat, -1)} title="Restar 1">−</button>
                      <button onClick={() => adjustStock(cat, 1)} title="Sumar 1">+</button>
                    </span>
                  </div>
                ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
