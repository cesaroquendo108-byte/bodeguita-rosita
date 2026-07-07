import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';

export default function Deliveries() {
  const { people, inventory, kits, registerKit, can } = useArocha();
  const [personId, setPersonId] = useState('');
  const [selectedItems, setSelectedItems] = useState([]); // [{ itemId, name, qty, maxStock }]
  const [notes, setNotes] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  const canRegister = can('deliveries.register') || can('census.edit');

  const activePeople = useMemo(() => people.filter((p) => p.presence !== 'Egresado'), [people]);

  const filteredInventory = useMemo(() => {
    if (!searchQuery.trim()) return inventory.filter(item => Number(item.stock) > 0);
    const q = searchQuery.toLowerCase();
    return inventory.filter(item => Number(item.stock) > 0 && item.name.toLowerCase().includes(q));
  }, [inventory, searchQuery]);

  const handleAddItem = (item) => {
    setSelectedItems(prev => {
      const exists = prev.find(i => i.itemId === item.id);
      if (exists) return prev;
      return [...prev, { itemId: item.id, name: item.name, qty: 1, maxStock: Number(item.stock) }];
    });
    setSearchQuery('');
    setShowSearchDropdown(false);
  };

  const handleRemoveItem = (itemId) => {
    setSelectedItems(prev => prev.filter(i => i.itemId !== itemId));
  };

  const handleQtyChange = (itemId, delta) => {
    setSelectedItems(prev => prev.map(item => {
      if (item.itemId === itemId) {
        const nextQty = Math.min(item.maxStock, Math.max(1, item.qty + delta));
        return { ...item, qty: nextQty };
      }
      return item;
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!personId) {
      window.alert('⚠️ Selecciona una persona protegida.');
      return;
    }
    if (selectedItems.length === 0) {
      window.alert('⚠️ Agrega al menos un artículo para la entrega.');
      return;
    }
    
    registerKit({ personId, items: selectedItems, description: '', notes });
    
    // Reset form
    setPersonId('');
    setSelectedItems([]);
    setNotes('');
    window.alert('✅ Entrega registrada y stock descontado con éxito.');
  };

  // Historial de hoy (últimas 15 entregas)
  const recentDeliveries = useMemo(() => {
    return kits.slice(0, 15).map(k => {
      const recipient = people.find(p => p.id === k.personId);
      return {
        ...k,
        recipientName: recipient ? recipient.name : 'Desconocido',
        recipientParish: recipient ? recipient.parish : ''
      };
    });
  }, [kits, people]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">📦 Control de Entregas</h1>
          <p className="page-sub">Registra salidas de suministros a personas protegidas con deducción automática de stock.</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
        {/* Columna Izquierda: Nueva Entrega */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 className="panel-title">🎁 Nueva Entrega de Suministros</h3>
          
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field">
              <label>1. Persona Protegida (Destinatario)</label>
              <select value={personId} onChange={(e) => setPersonId(e.target.value)} required>
                <option value="">-- Selecciona destinatario --</option>
                {activePeople.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.ci ? `(C.I. ${p.ci})` : ''} · {p.age} años
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ position: 'relative' }}>
              <label>2. Agregar Artículos del Inventario</label>
              <input
                type="text"
                placeholder="Buscar insumo (ej: agua, paracetamol)..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchDropdown(true);
                }}
                onFocus={() => setShowSearchDropdown(true)}
              />
              {showSearchDropdown && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  maxHeight: 200,
                  overflowY: 'auto',
                  zIndex: 10,
                  boxShadow: 'var(--shadow)',
                  marginTop: 4
                }}>
                  {filteredInventory.length === 0 ? (
                    <div style={{ padding: 10, fontSize: '0.84rem', color: 'var(--text-3)' }}>No hay artículos disponibles con stock.</div>
                  ) : (
                    filteredInventory.map(item => (
                      <div
                        key={item.id}
                        onClick={() => handleAddItem(item)}
                        style={{
                          padding: '10px 14px',
                          cursor: 'pointer',
                          borderBottom: '1px solid var(--border)',
                          fontSize: '0.88rem',
                          display: 'flex',
                          justifyContent: 'space-between',
                          background: 'var(--card)'
                        }}
                        onMouseEnter={(e) => e.target.style.background = 'var(--accent-light)'}
                        onMouseLeave={(e) => e.target.style.background = 'var(--card)'}
                      >
                        <span>{item.name} ({item.category})</span>
                        <b style={{ color: 'var(--accent)' }}>{item.stock} {item.unit}</b>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Listado de items a entregar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedItems.length === 0 ? (
                <div style={{
                  padding: 20,
                  border: '2px dashed var(--border-strong)',
                  borderRadius: 12,
                  textAlign: 'center',
                  color: 'var(--text-3)',
                  fontSize: '0.86rem'
                }}>
                  Aún no has agregado ningún insumo para esta entrega.
                </div>
              ) : (
                selectedItems.map((item) => (
                  <div key={item.itemId} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'var(--card-2)',
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: '1px solid var(--border)'
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>Máximo disponible: {item.maxStock}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleQtyChange(item.itemId, -1)}
                        style={{ padding: '4px 10px', minWidth: 'auto', border: '1px solid var(--border-strong)' }}
                        disabled={item.qty <= 1}
                      >
                        -
                      </button>
                      <span style={{ fontSize: '0.95rem', fontWeight: 'bold', minWidth: 20, textAlign: 'center' }}>
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleQtyChange(item.itemId, 1)}
                        style={{ padding: '4px 10px', minWidth: 'auto', border: '1px solid var(--border-strong)' }}
                        disabled={item.qty >= item.maxStock}
                      >
                        +
                      </button>
                      
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleRemoveItem(item.itemId)}
                        style={{ color: 'var(--critical)', border: 'none', marginLeft: 8, padding: 4 }}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="field">
              <label>Notas / Observaciones</label>
              <textarea
                rows={2}
                placeholder="Ej: Entrega semanal ordinaria, kits de higiene, etc..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <button type="submit" className="btn-primary" disabled={!canRegister || selectedItems.length === 0}>
              Registrar Entrega
            </button>
          </form>
        </div>

        {/* Columna Derecha: Historial de hoy */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 className="panel-title">📋 Entregas Recientes</h3>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-2)' }}>Timeline de insumos y kits familiares retirados del almacén hoy.</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', maxHeight: 500 }}>
            {recentDeliveries.length === 0 ? (
              <p className="empty-state">No se han registrado entregas todavía.</p>
            ) : (
              recentDeliveries.map((del) => (
                <div key={del.id} style={{
                  padding: 14,
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  background: 'var(--card)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 'bold', color: 'var(--accent)' }}>
                      🕒 {del.date}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>
                      Por: {del.by || 'Operador'}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.88rem', color: 'var(--text-1)' }}>
                    📦 Hacia: <strong>{del.recipientName}</strong> {del.recipientParish ? `(${del.recipientParish})` : ''}
                  </div>

                  <div style={{
                    padding: '8px 12px',
                    background: 'var(--card-2)',
                    borderRadius: 8,
                    fontSize: '0.84rem',
                    color: 'var(--text-2)'
                  }}>
                    {del.description}
                  </div>
                  {del.notes && <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', fontStyle: 'italic' }}>Nota: {del.notes}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
}
