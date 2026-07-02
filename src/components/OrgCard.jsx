import { useApp } from '../context/AppContext';

const TYPE_CLASS = {
  'Lugar Afectado': 'affected',
  'Hospital / C. Médico': 'medical',
  'Refugio': 'shelter',
  'Voluntarios': 'volunteers',
};

export default function OrgCard({ org }) {
  const { navigate, needsCountByOrg } = useApp();
  const count = needsCountByOrg(org.id);
  const goToNeeds = () => navigate('needs', { orgId: org.id });

  return (
    <article className="org-card" onClick={goToNeeds}>
      <div className="org-top">
        <span className={`badge-type ${TYPE_CLASS[org.type] || 'affected'}`}>{org.type}</span>
        <span className="badge-count">{count} nec.</span>
        {org.verified && <span className="badge-verified">🟢 Verificada</span>}
      </div>
      <h3 className="org-name">{org.name}</h3>
      <div className="org-line">📍 <span><b>{org.city}, {org.state}</b><br /><span className="muted">{org.address}</span></span></div>
      <div className="org-line">👤 <span>Contacto: <b>{org.contactName}</b></span></div>
      <div className="org-line">📞 <span><b>{org.contactPhone}</b></span></div>
      <div className="org-foot">
        <button className="see" onClick={(e) => { e.stopPropagation(); goToNeeds(); }}>Ver necesidades</button>
        <span className="arrow">›</span>
      </div>
    </article>
  );
}
