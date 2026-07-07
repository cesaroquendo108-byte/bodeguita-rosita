import { useState } from 'react';
import { useArocha } from '../context/ArochaContext';

const CATEGORIES = ['Infraestructura', 'Convivencia', 'Alimentación', 'Salud', 'Otro'];
const URGENCY_LEVELS = ['Bajo', 'Medio', 'Alto'];

export default function Complaints() {
  const {
    complaints = [],
    addComplaint,
    updateComplaintStatus,
    deleteComplaint,
    role,
    canDelete,
  } = useArocha();

  const [filter, setFilter] = useState('Todos');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showResolveModal, setShowResolveModal] = useState(null); // stores complaint id being resolved
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Form states for new complaint
  const [authorName, setAuthorName] = useState('');
  const [category, setCategory] = useState('Otro');
  const [urgency, setUrgency] = useState('Medio');
  const [description, setDescription] = useState('');

  const editable = role === 'admin' || role === 'collaborator';
  const isAdmin = role === 'admin';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!description.trim()) return;

    addComplaint({
      authorName: authorName.trim() || 'Anónimo',
      category,
      urgency,
      description: description.trim(),
    });

    // Reset and close
    setAuthorName('');
    setCategory('Otro');
    setUrgency('Medio');
    setDescription('');
    setShowAddModal(false);
  };

  const handleResolveSubmit = (e) => {
    e.preventDefault();
    if (!resolutionNotes.trim()) return;

    updateComplaintStatus(showResolveModal, 'Resuelta', resolutionNotes.trim());
    setResolutionNotes('');
    setShowResolveModal(null);
  };

  const filteredComplaints = complaints.filter((c) => {
    if (filter === 'Todos') return true;
    return c.status === filter;
  });

  const getUrgencyColor = (u) => {
    if (u === 'Alto') return 'var(--critical)';
    if (u === 'Medio') return 'var(--high)';
    return 'var(--low)';
  };

  const getStatusBadgeClass = (s) => {
    if (s === 'Resuelta') return 'badge-low';
    if (s === 'En revisión') return 'badge-medium';
    return 'badge-critical';
  };

  // Stats computation
  const stats = {
    pending: complaints.filter((c) => c.status === 'Pendiente').length,
    inReview: complaints.filter((c) => c.status === 'En revisión').length,
    resolved: complaints.filter((c) => c.status === 'Resuelta').length,
  };

  const isRegular = role === 'regular';

  if (isRegular) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1 className="page-title">📬 Buzón de Atención</h1>
            <p className="page-sub">Registra tus quejas, sugerencias o incidencias de forma segura y confidencial.</p>
          </div>
        </div>
        <div className="panel" style={{ maxWidth: 600, margin: '20px auto 0' }}>
          <h3 className="panel-title">✍️ Nuevo Reporte</h3>
          <form onSubmit={(e) => {
            e.preventDefault();
            if (!description.trim()) return;
            addComplaint({
              authorName: authorName.trim() || 'Anónimo',
              category,
              urgency,
              description: description.trim(),
            });
            setAuthorName('');
            setCategory('Otro');
            setUrgency('Medio');
            setDescription('');
            window.alert('✅ Reporte enviado con éxito al equipo de coordinación.');
          }} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field">
              <label>Nombre (opcional, deja en blanco para anónimo)</label>
              <input value={authorName} onChange={(e) => setAuthorName(e.target.value)} placeholder="Tu nombre" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div className="field">
                <label>Categoría</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Nivel de Urgencia</label>
                <select value={urgency} onChange={(e) => setUrgency(e.target.value)}>
                  {URGENCY_LEVELS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div className="field">
              <label>Descripción del Caso</label>
              <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Escribe aquí con la mayor cantidad de detalles posible..." required />
            </div>
            <button type="submit" className="btn-primary">Enviar Reporte</button>
          </form>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">📬 Buzón de Atención</h1>
          <p className="page-sub">Quejas, sugerencias e incidencias reportadas por las personas protegidas.</p>
        </div>
        <button className="btn-primary" onClick={() => setShowAddModal(true)}>
          ✍️ Registrar Reporte
        </button>
      </div>

      <div className="stats-grid">
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => setFilter('Pendiente')}>
          <span className="ico">📥</span>
          <div className="num" style={{ color: 'var(--critical)' }}>{stats.pending}</div>
          <div className="lbl">Pendientes</div>
        </div>
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => setFilter('En revisión')}>
          <span className="ico">🔍</span>
          <div className="num" style={{ color: 'var(--high)' }}>{stats.inReview}</div>
          <div className="lbl">En Revisión</div>
        </div>
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => setFilter('Resuelta')}>
          <span className="ico">✅</span>
          <div className="num" style={{ color: 'var(--low)' }}>{stats.resolved}</div>
          <div className="lbl">Resueltas</div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <h3 className="panel-title" style={{ margin: 0 }}>Historial de Reportes</h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['Todos', 'Pendiente', 'En revisión', 'Resuelta'].map((f) => (
              <button
                key={f}
                className={`btn-sm ${filter === f ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '6px 12px', border: filter === f ? 'none' : '1px solid var(--border-strong)', fontSize: '0.85rem' }}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {filteredComplaints.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-2)' }}>
            📬 No hay reportes en esta categoría.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Autor</th>
                  <th>Categoría</th>
                  <th>Urgencia</th>
                  <th>Reporte</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredComplaints.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                      {new Date(c.createdAt).toLocaleDateString('es-VE', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                    <td style={{ fontWeight: 500 }}>{c.authorName}</td>
                    <td>{c.category}</td>
                    <td>
                      <span style={{ color: getUrgencyColor(c.urgency), fontWeight: 600 }}>
                        {c.urgency}
                      </span>
                    </td>
                    <td style={{ maxWidth: 300, fontSize: '0.9rem' }}>
                      <div>{c.description}</div>
                      {c.resolutionNotes && (
                        <div style={{ marginTop: 6, fontSize: '0.82rem', color: 'var(--text-2)', borderLeft: '2px solid var(--low)', paddingLeft: 6 }}>
                          <b>Resolución:</b> {c.resolutionNotes}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${getStatusBadgeClass(c.status)}`}>
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {editable && c.status === 'Pendiente' && (
                          <button
                            className="btn-sm btn-ghost"
                            style={{ borderColor: 'var(--high)', color: 'var(--high)', padding: '4px 8px' }}
                            onClick={() => updateComplaintStatus(c.id, 'En revisión')}
                          >
                            🔍 Revisar
                          </button>
                        )}
                        {editable && c.status !== 'Resuelta' && (
                          <button
                            className="btn-sm btn-ghost"
                            style={{ borderColor: 'var(--low)', color: 'var(--low)', padding: '4px 8px' }}
                            onClick={() => setShowResolveModal(c.id)}
                          >
                            ✅ Resolver
                          </button>
                        )}
                        {canDelete && (
                          <button
                            className="btn-ghost"
                            style={{ color: 'var(--critical)', padding: '0 8px', minWidth: 32, minHeight: 32 }}
                            onClick={() => {
                              if (confirm('¿Estás seguro de eliminar este reporte?')) {
                                deleteComplaint(c.id);
                              }
                            }}
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Write/New Complaint Modal */}
      {showAddModal && (
        <div className="modal-backdrop" style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, justifyContent: 'center', alignItems: 'center' }}>
          <div className="panel" style={{ width: '100%', maxWidth: 500, margin: 20 }}>
            <h3 className="panel-title">✍️ Registrar en Buzón de Atención</h3>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label>Autor / Afectado</label>
                <input
                  type="text"
                  placeholder="Anónimo (dejar vacío si prefiere)"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 8 }}
                />
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <div className="field" style={{ flex: 1 }}>
                  <label>Categoría</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 8 }}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="field" style={{ flex: 1 }}>
                  <label>Urgencia</label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 8 }}
                  >
                    {URGENCY_LEVELS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label>Descripción del Reporte</label>
                <textarea
                  placeholder="Describe la queja, sugerencia o incidencia con el mayor detalle posible..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  required
                  style={{ width: '100%', padding: '8px 12px', background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 8, resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                <button type="button" className="btn-ghost" onClick={() => setShowAddModal(false)} style={{ padding: '8px 16px' }}>
                  Cancelar
                </button>
                <button type="submit" className="btn-primary" style={{ padding: '8px 16px' }}>
                  Guardar Reporte
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Modal */}
      {showResolveModal && (
        <div className="modal-backdrop" style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, justifyContent: 'center', alignItems: 'center' }}>
          <div className="panel" style={{ width: '100%', maxWidth: 500, margin: 20 }}>
            <h3 className="panel-title">✅ Resolver Reporte</h3>
            <form onSubmit={handleResolveSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label>Notas de Resolución</label>
                <textarea
                  placeholder="Detalla qué acciones se tomaron para solucionar esta queja/sugerencia..."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  rows={4}
                  required
                  style={{ width: '100%', padding: '8px 12px', background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 8, resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                <button type="button" className="btn-ghost" onClick={() => setShowResolveModal(null)} style={{ padding: '8px 16px' }}>
                  Cancelar
                </button>
                <button type="submit" className="btn-primary" style={{ padding: '8px 16px' }}>
                  Marcar como Resuelto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
