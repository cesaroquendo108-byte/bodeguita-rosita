import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { CATEGORIES, UNITS, ENTES } from '../data/mockData';
import VenezuelaSelectors from '../components/VenezuelaSelectors';
import { exportToCSV, exportToExcel } from '../utils/csv';
import pb from '../pocketbase';

const EMPTY = { name: '', category: CATEGORIES[0].id, unit: UNITS[0], stock: 0, goal: 10, unitCost: 0, gramsPerUnit: 0, ente: 'Otro', isStateAsset: false, notaEntrega: '', state: 'Miranda', municipality: 'Sucre', parish: 'Petare', expiryDate: '', serialNumber: '' };

export default function Inventory() {
  const { inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem, treasury, can, canDelete, canEditInventory, canMoveInventory, applyMovement, movements, hygieneDemand, addHygieneDeficitToRequirements, demographics, assets, loanAsset, returnAsset, people, role } = useArocha();
  const isRegular = role === 'regular';
  const [movForm, setMovForm] = useState({ itemId: '', type: 'Salida', qty: 1, concept: '' });
  const [movMsg, setMovMsg] = useState('');
  const [hygieneAdded, setHygieneAdded] = useState({});
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [catFilter, setCatFilter] = useState('Todas');
  const [scanBusy, setScanBusy] = useState(false);
  const [scanItems, setScanItems] = useState(null);
  const [scanMsg, setScanMsg] = useState('');

  const handleScanFile = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    setScanBusy(true); setScanItems(null); setScanMsg('');
    try {
      const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      const resp = await fetch('/api/arocha/scan-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token || '' },
        body: JSON.stringify({ image: dataUrl, commit: false }),
      });
      const d = await resp.json();
      if (!d.ok) setScanMsg(`⚠ ${d.error || 'No se pudo leer la factura.'}${pb.authStore.token ? '' : ' (inicia sesión con tu cuenta real, no demo)'}`);
      else { setScanItems({ ente: d.ente, nota: d.nota, items: d.items || [] }); if (!(d.items || []).length) setScanMsg('No detecté renglones en la imagen.'); }
    } catch (err) { setScanMsg(`⚠ ${err.message}`); }
    finally { setScanBusy(false); }
  };
  const confirmScan = () => {
    const { ente, nota, items } = scanItems;
    items.forEach((it) => addInventoryItem({ name: it.name, category: it.category, unit: it.unit, stock: it.qty, goal: it.qty, ente: ente || 'Otro', notaEntrega: nota || '' }));
    setScanMsg(`✓ ${items.length} renglón(es) agregados al inventario.`);
    setScanItems(null);
    setTimeout(() => setScanMsg(''), 4000);
  };

  const filtered = useMemo(
    () => inventory.filter((i) => catFilter === 'Todas' || i.category === catFilter),
    [inventory, catFilter],
  );

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const clean = {
      ...form,
      stock: Number(form.stock) || 0, goal: Number(form.goal) || 0,
      unitCost: Number(form.unitCost) || 0, gramsPerUnit: Number(form.gramsPerUnit) || 0,
    };
    if (editing) updateInventoryItem(editing, clean);
    else addInventoryItem(clean);
    setForm(EMPTY); setEditing(null); setShowForm(false);
  };

  const startEdit = (i) => {
    setEditing(i.id);
    setForm({ name: i.name, category: i.category, unit: i.unit, stock: i.stock, goal: i.goal, unitCost: i.unitCost || 0, gramsPerUnit: i.gramsPerUnit || 0, ente: i.ente || 'Otro', isStateAsset: !!i.isStateAsset, notaEntrega: i.notaEntrega || '', state: i.state || 'Miranda', municipality: i.municipality || 'Sucre', parish: i.parish || 'Petare', expiryDate: i.expiryDate || '', serialNumber: i.serialNumber || '' });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const catIcon = (cat) => (CATEGORIES.find((c) => c.id === cat) || { icon: '📦' }).icon;
  const levelClass = (i) => {
    const pct = Number(i.goal) > 0 ? Number(i.stock) / Number(i.goal) : 1;
    if (pct < 0.25) return 'stock-danger';
    if (pct < 0.6) return 'stock-warn';
    return 'stock-ok';
  };
  const fmt = (n) => Number(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const exportInventory = (format) => {
    const sorted = [...inventory]
      .map((i) => ({ ...i, total: (Number(i.stock) * Number(i.unitCost || 0)).toFixed(2) }))
      .sort((a, b) => {
        const catA = String(a.category || '').toLowerCase();
        const catB = String(b.category || '').toLowerCase();
        if (catA !== catB) return catA.localeCompare(catB);
        return String(a.name || '').toLowerCase().localeCompare(String(b.name || '').toLowerCase());
      });

    const headers = [
      { key: 'name', label: 'Insumo' }, { key: 'category', label: 'Categoría' },
      { key: 'stock', label: 'Stock Actual' }, { key: 'goal', label: 'Meta' },
      { key: 'unit', label: 'Unidad' }, { key: 'unitCost', label: 'Costo Unitario USD' },
      { key: 'total', label: 'Valor Total USD' }, { key: 'state', label: 'Estado' }, { key: 'municipality', label: 'Municipio' }, { key: 'parish', label: 'Parroquia' },
    ];

    if (format === 'csv') {
      exportToCSV(sorted, headers, 'inventario-almacen');
    } else {
      exportToExcel(sorted, headers, 'inventario-almacen');
    }
  };

  const categorySummary = useMemo(() => {
    const summary = {};
    CATEGORIES.forEach(c => {
      summary[c.id] = { icon: c.icon, stock: 0, goal: 0, count: 0 };
    });
    inventory.forEach(i => {
      const cat = i.category || 'Otro';
      if (!summary[cat]) {
        summary[cat] = { icon: '📦', stock: 0, goal: 0, count: 0 };
      }
      summary[cat].stock += Number(i.stock || 0);
      summary[cat].goal += Number(i.goal || 0);
      summary[cat].count += 1;
    });

    return Object.entries(summary)
      .filter(([_, data]) => data.count > 0)
      .map(([name, data]) => {
        const pct = data.goal > 0 ? (data.stock / data.goal) * 100 : 100;
        let label = '🟢 Disponible';
        let cls = 'adquirido';
        let barClass = 'stock-ok';
        if (pct < 25) {
          label = '🔴 Crítico';
          cls = 'critico';
          barClass = 'stock-danger';
        } else if (pct < 75) {
          label = '🟡 Abastecimiento Moderado';
          cls = 'pendiente';
          barClass = 'stock-warn';
        }
        return { name, icon: data.icon, label, cls, barClass, pct };
      });
  }, [inventory]);

  if (isRegular) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1 className="page-title">📦 Recursos Disponibles</h1>
            <p className="page-sub">Resumen de disponibilidad de suministros en el campamento.</p>
          </div>
        </div>

        <div className="panel">
          <h3 className="panel-title">📊 Resumen de Inventario por Categoría</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-2)', marginBottom: 20 }}>
            Por razones de seguridad y orden logístico, se muestra el estado general de abastecimiento en lugar de cantidades exactas.
          </p>

          <div className="inventory-summary-grid">
            {categorySummary.map((c) => (
              <div key={c.name} className="stat-card inventory-summary-card">
                <div className="inventory-summary-header">
                  <span className="inventory-summary-title">
                    {c.icon} {c.name}
                  </span>
                  <span className={`badge ${c.cls}`} style={{ textTransform: 'none', fontSize: '0.74rem' }}>{c.label}</span>
                </div>
                <div className={`stock-bar ${c.barClass}`} style={{ marginTop: 'auto' }}>
                  <div style={{ width: `${Math.min(100, c.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">📦 Recursos Disponibles
            {!isRegular && (
              <>
                <button className="btn-ghost btn-sm" style={{ marginLeft: 10 }} onClick={() => exportInventory('csv')}>📥 CSV</button>
                <button className="btn-ghost btn-sm" style={{ marginLeft: 6 }} onClick={() => exportInventory('excel')}>📥 Excel</button>
              </>
            )}
          </h1>
          {isRegular ? (
            <p className="page-sub">Consulta de insumos y recursos en el campamento.</p>
          ) : (
            <p className="page-sub">
              Valor actual del almacén: <b style={{ color: 'var(--info)' }}>${fmt(treasury.inventoryValue)}</b> ·
              costo de faltantes: <b style={{ color: 'var(--medium)' }}>${fmt(treasury.deficitCost)}</b>
            </p>
          )}
        </div>
        {canEditInventory && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label className="btn-ghost" style={{ cursor: scanBusy ? 'wait' : 'pointer', margin: 0, display: 'inline-flex', alignItems: 'center' }}>
              {scanBusy ? '🧾 Leyendo factura…' : '📸 Escanear factura (IA)'}
              <input type="file" accept="image/*" capture="environment" onChange={handleScanFile} style={{ display: 'none' }} disabled={scanBusy} />
            </label>
            <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY); }}>
              {showForm ? '✕ Cerrar' : '+ Nuevo insumo'}
            </button>
          </div>
        )}
      </div>

      {scanMsg && <div className={`badge ${scanMsg.startsWith('✓') ? 'adquirido' : 'critico'}`} style={{ display: 'block', marginBottom: 12, textTransform: 'none', padding: 10 }}>{scanMsg}</div>}
      {scanItems && (
        <div className="panel" style={{ borderColor: 'var(--accent-dark)' }}>
          <h3 className="panel-title">🧾 Factura leída por IA {scanItems.ente ? `· ${scanItems.ente}` : ''} {scanItems.nota ? `· nota ${scanItems.nota}` : ''}</h3>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Renglón</th><th>Cant.</th><th>Unidad</th><th>Categoría</th></tr></thead>
              <tbody>
                {scanItems.items.map((it, ix) => (
                  <tr key={ix}>
                    <td style={{ fontWeight: 600 }}>{it.name}</td>
                    <td>{it.qty}</td><td>{it.unit}</td><td>{it.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button className="btn-primary" onClick={confirmScan}>✓ Agregar {scanItems.items.length} al inventario</button>
            <button className="btn-ghost" onClick={() => setScanItems(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {showForm && canEditInventory && (
        <div className="panel">
          <h3 className="panel-title">{editing ? '✏️ Editar insumo' : '➕ Nuevo insumo'}</h3>
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Nombre del insumo</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej: Crema dental" autoFocus />
              </div>
              <div className="field">
                <label>Categoría</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c.id}>{c.id}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Unidad</label>
                <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                  {UNITS.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Stock actual</label>
                <input type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
              </div>
              <div className="field">
                <label>Stock ideal (meta)</label>
                <input type="number" min="0" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} />
              </div>
              <div className="field">
                <label>Costo por unidad (USD)</label>
                <input type="number" min="0" step="0.01" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} />
              </div>
              <div className="field">
                <label>Gramos por unidad (si es comida)</label>
                <input type="number" min="0" value={form.gramsPerUnit} onChange={(e) => setForm({ ...form, gramsPerUnit: e.target.value })} placeholder="0 si no aplica" />
              </div>
              <VenezuelaSelectors
                stateValue={form.state}
                municipalityValue={form.municipality}
                parishValue={form.parish}
                onChange={({ state, municipality, parish }) => setForm({ ...form, state, municipality, parish })}
              />
              <div className="field">
                <label>Ente donante</label>
                <select value={form.ente} onChange={(e) => setForm({ ...form, ente: e.target.value })}>
                  {ENTES.map((en) => <option key={en}>{en}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Nota de entrega</label>
                <input value={form.notaEntrega} onChange={(e) => setForm({ ...form, notaEntrega: e.target.value })} placeholder="Ej: 2026-215 / s/n" />
              </div>
              <div className="field">
                <label>Fecha de vencimiento (opcional)</label>
                <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
              </div>
              <div className="field" style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginBottom: 0 }}>
                  <input type="checkbox" checked={form.isStateAsset} onChange={(e) => setForm({ ...form, isStateAsset: e.target.checked })} style={{ width: 'auto' }} />
                  🏛️ Bien del Estado (activar fiscalización con código de barras)
                </label>
                {form.isStateAsset && (
                  <div style={{ marginTop: 6 }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-2)', display: 'block', marginBottom: 4 }}>Número de Serie Real/Original</label>
                    <input value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} placeholder="Ej: SN-4920492-CORPOELEC" />
                  </div>
                )}
              </div>
            </div>
            <button type="submit" className="btn-primary">{editing ? 'Guardar cambios' : 'Agregar al inventario'}</button>
          </form>
        </div>
      )}

      {canMoveInventory && (
        <div className="panel">
          <h3 className="panel-title">🔄 Movimiento de almacén (entrada / salida auditada)</h3>
          {movMsg && <div className={`badge ${movMsg.startsWith('✓') ? 'adquirido' : 'critico'}`} style={{ display: 'inline-block', marginBottom: 10, textTransform: 'none', padding: 8 }}>{movMsg}</div>}
          <form className="form-row" onSubmit={(e) => {
            e.preventDefault();
            const res = applyMovement(movForm);
            setMovMsg(res.ok ? '✓ Movimiento registrado' : `⚠ ${res.error}`);
            if (res.ok) setMovForm({ itemId: '', type: 'Salida', qty: 1, concept: '' });
            setTimeout(() => setMovMsg(''), 4000);
          }}>
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Insumo</label>
              <select value={movForm.itemId} onChange={(e) => setMovForm({ ...movForm, itemId: e.target.value })} required>
                <option value="">— elegir —</option>
                {inventory.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.stock} {i.unit})</option>)}
              </select>
            </div>
            <div className="field"><label>Tipo</label>
              <select value={movForm.type} onChange={(e) => setMovForm({ ...movForm, type: e.target.value })}>
                <option>Salida</option><option>Entrada</option>
              </select>
            </div>
            <div className="field"><label>Cantidad</label><input type="number" inputMode="numeric" min="1" value={movForm.qty} onChange={(e) => setMovForm({ ...movForm, qty: e.target.value })} /></div>
            <div className="field" style={{ gridColumn: 'span 2' }}><label>Concepto</label><input value={movForm.concept} onChange={(e) => setMovForm({ ...movForm, concept: e.target.value })} placeholder='Ej: Consumo almuerzo del martes' required /></div>
            <button type="submit" className="btn-primary" style={{ alignSelf: 'end' }}>Registrar</button>
          </form>
          {movements.length > 0 && (
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="data">
                <thead><tr><th>Fecha</th><th>Insumo</th><th>Mov.</th><th>Cant.</th><th>Concepto</th><th>Por</th></tr></thead>
                <tbody>
                  {movements.slice(0, 12).map((m) => (
                    <tr key={m.id}>
                      <td style={{ fontSize: '0.76rem', color: 'var(--text-3)' }}>{m.date}</td>
                      <td style={{ fontWeight: 600 }}>{m.itemName}</td>
                      <td><span className={`badge ${m.type === 'Entrada' ? 'adquirido' : 'critico'}`}>{m.type}</span></td>
                      <td>{m.qty}</td><td style={{ fontSize: '0.8rem' }}>{m.concept}</td><td style={{ fontSize: '0.8rem' }}>{m.by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!isRegular && (
        <>
          <div className="panel">
            <h3 className="panel-title">🔑 Control de Préstamos de Equipos</h3>
            {assets.map((a) => {
              const borrower = a.borrowedBy ? (people.find((p) => p.id === a.borrowedBy) || {}).name : null;
              const loanablePeople = people.filter((p) => p.presence !== 'Egresado');
              return (
                <div className={`verify-row ${a.status === 'Disponible' ? 'ok' : ''}`} key={a.id} style={a.status !== 'Disponible' ? { borderColor: 'var(--medium-border)', background: 'var(--medium-bg)' } : {}}>
                  <span className="name">{a.name}</span>
                  {a.status === 'Disponible' ? (
                    can('asset.loan') ? (
                      <select className="select" style={{ marginLeft: 'auto' }} value="" disabled={loanablePeople.length === 0} onChange={(e) => e.target.value && loanAsset(a.id, e.target.value)}>
                        <option value="">{loanablePeople.length === 0 ? 'Sin personas (censo vacío)' : 'Prestar a…'}</option>
                        {loanablePeople.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    ) : <span className="badge adquirido" style={{ marginLeft: 'auto' }}>Disponible</span>
                  ) : (
                    <>
                      <span className="detail" style={{ marginLeft: 'auto' }}>prestado a <b>{borrower}</b> · {a.borrowedAt}</span>
                      {can('asset.loan') && <button className="btn-sm btn-confirm" onClick={() => returnAsset(a.id)}>↩️ Registrar Devolución</button>}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="panel">
            <h3 className="panel-title">🧼 Calculadora de Consumo de Higiene (según censo: {demographics.total} personas, {demographics.toddlers} niño(s) ≤3 años)</h3>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr><th>Insumo de aseo</th><th>Regla</th><th>Demanda semanal</th><th>Stock actual</th><th>Estado</th><th /></tr>
                </thead>
                <tbody>
                  {hygieneDemand.map((h) => (
                    <tr key={h.item}>
                      <td style={{ fontWeight: 600 }}>{h.item}</td>
                      <td style={{ color: 'var(--text-3)', fontSize: '0.76rem' }}>{h.rule}</td>
                      <td><b>{h.demand}</b> {h.unit}</td>
                      <td>{h.registered ? `${h.stock} ${h.unit}` : 'no registrado'}</td>
                      <td>
                        {h.demand === 0 && h.stock === 0 ? (
                          <span className="badge" style={{ background: 'var(--border-strong)', color: 'var(--text-3)', textTransform: 'none' }}>Sin existencias (sin demanda)</span>
                        ) : h.ok ? (
                          <span className="badge adquirido">✓ Abastecido</span>
                        ) : (
                          <span className="badge critico">Deficitario (−{h.deficit})</span>
                        )}
                      </td>
                      <td>
                        {!h.ok && can('add') && (
                          hygieneAdded[h.item]
                            ? <span className="badge adquirido" style={{ textTransform: 'none' }}>✓ Requerido</span>
                            : (
                              <button className="btn-sm btn-edit" onClick={() => { addHygieneDeficitToRequirements(h); setHygieneAdded((prev) => ({ ...prev, [h.item]: true })); }}>
                                🛒 Requerir {h.deficit}
                              </button>
                            )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <div className="panel">
        <div className="field" style={{ maxWidth: 260, marginBottom: 14 }}>
          <label>Filtrar por categoría</label>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option>Todas</option>
            {CATEGORIES.map((c) => <option key={c.id}>{c.id}</option>)}
          </select>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Insumo</th><th>Categoría</th><th>Stock / Meta</th>{!isRegular && <th>Costo und.</th>}<th>Nivel</th>{!isRegular && <th />}</tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={isRegular ? 4 : 6} className="empty-state">No hay insumos en esta categoría.</td></tr>
              ) : filtered.map((i) => {
                const pct = Number(i.goal) > 0 ? Math.min(100, (Number(i.stock) / Number(i.goal)) * 100) : 100;
                const danger = pct < 25;
                return (
                  <tr key={i.id}>
                    <td style={{ fontWeight: 600 }}>{catIcon(i.category)} {i.name}</td>
                    <td>{i.category}</td>
                    <td>
                      <b>{i.stock}</b> <span style={{ color: 'var(--text-3)' }}>/ {i.goal} {i.unit}</span>
                      {danger && <div className="stock-alert">⚠ Desabastecimiento</div>}
                    </td>
                    {!isRegular && <td>${fmt(i.unitCost || 0)}</td>}
                    <td>
                      <div className={`stock-bar ${levelClass(i)}`}><div style={{ width: `${pct}%` }} /></div>
                    </td>
                    {!isRegular && (
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {canEditInventory && <button className="btn-sm btn-edit" onClick={() => startEdit(i)}>✏️</button>}{' '}
                        {canDelete && <button className="btn-sm btn-delete" onClick={() => { if (window.confirm(`¿Eliminar "${i.name}"?`)) deleteInventoryItem(i.id); }}>🗑️</button>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
