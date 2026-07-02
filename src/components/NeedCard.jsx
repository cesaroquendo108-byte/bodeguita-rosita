import { useApp } from '../context/AppContext';
import ProgressBar from './ProgressBar';

const URGENCY_CLASS = { 'Crítica': 'critica', 'Alta': 'alta', 'Media': 'media', 'Baja': 'baja' };

export default function NeedCard({ need, onHelp }) {
  const { orgById } = useApp();
  const org = orgById(need.orgId);
  const ucls = URGENCY_CLASS[need.urgency] || 'media';
  const completed = need.received >= need.goal;

  return (
    <article className={`need-card ${ucls}`}>
      <div className="need-top">
        <span className={`badge-urgency ${ucls}`}>
          {need.urgency === 'Crítica' ? '⚠ ' : ''}{need.urgency === 'Crítica' ? 'CRÍTICO' : need.urgency.toUpperCase()}
        </span>
        <span className="badge-cat">{need.category}</span>
      </div>

      <h3 className="need-title">{need.title}</h3>

      <div className="need-meta">
        <span className="org">🏢 {org ? org.name : 'Organización'}</span>
        <span>📍 {org ? `${org.city}, ${org.state}` : ''}</span>
        {org && <span className="addr">{org.address}</span>}
        <span className="date">🕒 {need.publishedAt}</span>
      </div>

      <ProgressBar received={need.received} inTransit={need.inTransit} goal={need.goal} />

      {!completed && (
        need.urgency === 'Crítica' ? (
          <button className="btn-action critica" onClick={() => onHelp(need)}>⚠️ Ayudar ahora</button>
        ) : (
          <button className={`btn-action ${ucls}`} onClick={() => onHelp(need)}>📈 Ver y ayudar</button>
        )
      )}
    </article>
  );
}
