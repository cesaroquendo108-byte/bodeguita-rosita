import { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, URGENCIES, STATES } from '../data/mockData';
import NeedCard from '../components/NeedCard';
import DonationModal from '../components/DonationModal';

export default function Needs() {
  const { needs, orgById, viewParams, navigate } = useApp();
  const [category, setCategory] = useState('Todas');
  const [urgency, setUrgency] = useState('Todas');
  const [stateFilter, setStateFilter] = useState(viewParams.state || 'Todo el país');
  const [orgFilter, setOrgFilter] = useState(viewParams.orgId || null);
  const [query, setQuery] = useState('');
  const [helping, setHelping] = useState(null);

  // Sincroniza filtros que llegan por navegacion (mapa / tarjeta de organizacion)
  useEffect(() => {
    if (viewParams.state) setStateFilter(viewParams.state);
    if (viewParams.orgId) setOrgFilter(viewParams.orgId);
  }, [viewParams]);

  const filtered = useMemo(() => needs.filter((n) => {
    const org = orgById(n.orgId);
    if (orgFilter && n.orgId !== orgFilter) return false;
    if (category !== 'Todas' && n.category !== category) return false;
    if (urgency !== 'Todas' && n.urgency !== urgency) return false;
    if (stateFilter !== 'Todo el país' && (!org || org.state !== stateFilter)) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      const inTitle = n.title.toLowerCase().includes(q);
      const inOrg = org && org.name.toLowerCase().includes(q);
      if (!inTitle && !inOrg) return false;
    }
    return true;
  }), [needs, category, urgency, stateFilter, orgFilter, query, orgById]);

  const filteredOrg = orgFilter ? orgById(orgFilter) : null;

  return (
    <>
      <div className="filters">
        <div className="container">
          <div className="chip-row">
            <button className={`chip ${category === 'Todas' ? 'active' : ''}`} onClick={() => setCategory('Todas')}>
              ⊞ Todas
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                className={`chip ${category === c.id ? 'active' : ''}`}
                onClick={() => setCategory(c.id)}
              >
                {c.icon} {c.id}
              </button>
            ))}
          </div>

          <div className="filter-row2">
            <span className="filter-lbl">Urgencia:</span>
            <button className={`urgency-pill all ${urgency === 'Todas' ? 'active' : ''}`} onClick={() => setUrgency('Todas')}>Todas</button>
            {URGENCIES.map((u) => {
              const cls = { 'Crítica': 'critica', 'Alta': 'alta', 'Media': 'media', 'Baja': 'baja' }[u];
              return (
                <button
                  key={u}
                  className={`urgency-pill ${cls} ${urgency === u ? 'active' : ''}`}
                  onClick={() => setUrgency(u)}
                >
                  {u}
                </button>
              );
            })}
            <span className="filter-lbl" style={{ marginLeft: 8 }}>Estado:</span>
            <select className="select" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
              <option>Todo el país</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>

          <input
            className="search-input"
            placeholder="Buscar por nombre de necesidad u organización..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          {filteredOrg && (
            <div className="org-filter-note">
              Mostrando solo necesidades de <b>{filteredOrg.name}</b>
              <button onClick={() => { setOrgFilter(null); navigate('needs'); }} title="Quitar filtro">✕</button>
            </div>
          )}
        </div>
      </div>

      <div className="container grid-needs">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <p style={{ fontSize: '2rem', marginBottom: 10 }}>🔎</p>
            <p>No hay necesidades que coincidan con los filtros seleccionados.</p>
          </div>
        ) : (
          filtered.map((n) => <NeedCard key={n.id} need={n} onHelp={setHelping} />)
        )}
      </div>

      {helping && <DonationModal need={helping} onClose={() => setHelping(null)} />}
    </>
  );
}
