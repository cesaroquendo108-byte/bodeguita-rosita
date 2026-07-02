import { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { STATES, ORG_TYPES } from '../data/mockData';
import OrgCard from '../components/OrgCard';

export default function Orgs() {
  const { organizations, needsCountByOrg } = useApp();
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('Todo el país');
  const [typeFilter, setTypeFilter] = useState('Todos los tipos');

  const filtered = useMemo(() => {
    const list = organizations.filter((o) => {
      if (stateFilter !== 'Todo el país' && o.state !== stateFilter) return false;
      if (typeFilter !== 'Todos los tipos' && o.type !== typeFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        if (![o.name, o.city, o.state].some((f) => f.toLowerCase().includes(q))) return false;
      }
      return true;
    });
    // ordenadas por cantidad de necesidades activas
    return [...list].sort((a, b) => needsCountByOrg(b.id) - needsCountByOrg(a.id));
  }, [organizations, query, stateFilter, typeFilter, needsCountByOrg]);

  return (
    <>
      <div className="container page-head">
        <h1 className="section-title">Hospitales, Refugios y Lugares Afectados</h1>
        <p className="section-sub">Selecciona una organización para ver sus necesidades actuales.</p>
        <input
          className="search-input"
          placeholder="Buscar organización por nombre, ciudad o estado..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ marginTop: 0 }}
        />
        <div className="filter-row2">
          <select className="select" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
            <option>Todo el país</option>
            {STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option>Todos los tipos</option>
            {ORG_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <span className="filter-lbl">{filtered.length} organizaciones · ordenadas por necesidades</span>
        </div>
      </div>

      <div className="container grid-orgs">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <p style={{ fontSize: '2rem', marginBottom: 10 }}>📍</p>
            <p>No se encontraron organizaciones con esos criterios.</p>
          </div>
        ) : (
          filtered.map((o) => <OrgCard key={o.id} org={o} />)
        )}
      </div>
    </>
  );
}
