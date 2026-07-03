import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { SEXES, CONDITIONS, PARISHES, PRESENCE, SCHOOLING } from '../data/mockData';
import { exportToCSV, exportToExcel } from '../utils/csv';

const compressImage = (file, maxWidth, maxHeight, quality = 0.75) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
    };
  });
};

const EMPTY = { name: '', age: '', ci: '', sex: SEXES[0], condition: 'Ninguna', medication: 'Ninguna', parish: PARISHES[0], presence: 'Presente', schooling: 'No aplica', photo: '', ci_photo: '' };

export default function Census() {
  const {
    people, demographics, addPerson, updatePerson, deletePerson, can, canDelete,
    medicineStatusFor, requireMedicine, medDoseToday, registerMedDose,
    exitPasses, addExitPass, confirmReturn, overduePasses, registerKit, kits,
  } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState('');
  const [required, setRequired] = useState({});
  const [passForm, setPassForm] = useState(null); // { childId }
  const [kitForm, setKitForm] = useState(null); // { personId }
  const [cedulaLookup, setCedulaLookup] = useState({ nac: 'V', loading: false, msg: '', ok: false });

  const filtered = useMemo(() => {
    if (!query.trim()) return people;
    const q = query.toLowerCase();
    return people.filter((p) => [p.name, p.ci, p.condition, p.medication].some((f) => String(f).toLowerCase().includes(q)));
  }, [people, query]);

  const handlePhotoChange = async (e, field) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const size = field === 'photo' ? 240 : 480;
      const dataUrl = await compressImage(file, size, size);
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
    } catch (err) {
      console.error('Error al comprimir foto:', err);
    }
  };

  const buscarCedula = async () => {
    const digits = String(form.ci).replace(/\D/g, '');
    if (!digits) { setCedulaLookup((s) => ({ ...s, msg: 'Escribe la cédula primero.', ok: false })); return; }
    setCedulaLookup((s) => ({ ...s, loading: true, msg: '', ok: false }));
    try {
      const r = await fetch(`/api/cedula?nacionalidad=${cedulaLookup.nac}&cedula=${digits}`);
      const d = await r.json();
      if (d.status === 200) {
        setForm((f) => ({ ...f, name: d.nombre, ci: d.cedula }));
        setCedulaLookup((s) => ({ ...s, loading: false, ok: true, msg: `✓ ${d.nombre}${d.estado ? ` · ${d.estado}` : ''}` }));
      } else {
        setCedulaLookup((s) => ({ ...s, loading: false, ok: false, msg: `⚠ ${d.error || 'No se pudo consultar.'}` }));
      }
    } catch {
      setCedulaLookup((s) => ({ ...s, loading: false, ok: false, msg: '⚠ Sin conexión con el servicio de cédula.' }));
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editing) updatePerson(editing, { ...form, age: Number(form.age) || 0 });
    else addPerson(form);
    setForm(EMPTY); setEditing(null); setShowForm(false);
  };
  const startEdit = (p) => {
    setEditing(p.id);
    setForm({
      name: p.name,
      age: p.age,
      ci: p.ci,
      sex: p.sex,
      condition: p.condition,
      medication: p.medication,
      parish: p.parish || PARISHES[0],
      presence: p.presence || 'Presente',
      schooling: p.schooling || 'No aplica',
      photo: p.photo || '',
      ci_photo: p.ci_photo || '',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exportCensus = () => exportToCSV(people, [
    { key: 'name', label: 'Nombre Completo' }, { key: 'age', label: 'Edad' },
    { key: 'ci', label: 'Cédula (C.I.)' }, { key: 'sex', label: 'Sexo' },
    { key: 'condition', label: 'Afectación Médica' }, { key: 'medication', label: 'Medicación' },
    { key: 'parish', label: 'Parroquia' }, { key: 'presence', label: 'Presencia' },
    { key: 'schooling', label: 'Escolaridad' },
  ], 'censo-damnificados');

  const exportCensusExcel = () => exportToExcel(people, [
    { key: 'name', label: 'Nombre Completo' }, { key: 'age', label: 'Edad' },
    { key: 'ci', label: 'Cédula (C.I.)' }, { key: 'sex', label: 'Sexo' },
    { key: 'condition', label: 'Afectación Médica' }, { key: 'medication', label: 'Medicación' },
    { key: 'parish', label: 'Parroquia' }, { key: 'presence', label: 'Presencia' },
    { key: 'schooling', label: 'Escolaridad' },
  ], 'censo-damnificados');

  const minors = people.filter((p) => p.age < 18 && p.presence !== 'Egresado');
  const activePasses = exitPasses.filter((p) => p.status === 'Fuera');
  const D = demographics;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🧑‍🤝‍🧑 Censo de Damnificados</h1>
          <p className="page-sub">{D.total} activos · {D.presentCount} presentes hoy · {D.unschooledMinors.length} menor(es) sin escuela.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-ghost" onClick={exportCensus}>📥 Exportar CSV</button>
          <button className="btn-ghost" onClick={exportCensusExcel}>📥 Exportar Excel</button>
          {can('census.add') && (
            <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY); }}>
              {showForm ? '✕ Cerrar' : '+ Registrar persona'}
            </button>
          )}
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card"><span className="ico">🧑‍🤝‍🧑</span><div className="num">{D.total}</div><div className="lbl">Activos ({D.presentCount} presentes)</div><div className="extra">♀ {D.female} · ♂ {D.male}</div></div>
        <div className="stat-card"><span className="ico">🧒</span><div className="num">{D.kids}</div><div className="lbl">Niños (0-12)</div><div className="extra">{D.teens} adolescentes · {D.toddlers} bebés ≤3</div></div>
        <div className="stat-card"><span className="ico">🎒</span><div className="num" style={{ color: D.unschooledMinors.length ? 'var(--critical)' : 'var(--low)' }}>{D.unschooledMinors.length}</div><div className="lbl">Menores desescolarizados</div><div className="extra">coordinar cupos o tutoría</div></div>
        <div className="stat-card"><span className="ico">🚑</span><div className="num" style={{ color: D.medicalAlerts.length ? 'var(--critical)' : 'var(--low)' }}>{D.medicalAlerts.length}</div><div className="lbl">Alertas médicas</div><div className="extra">con medicación específica</div></div>
      </div>

      {overduePasses.length > 0 && (
        <div className="panel" style={{ borderColor: 'var(--critical)' }}>
          <h3 className="panel-title" style={{ color: 'var(--critical)' }}>🚨 RETRASO CRÍTICO — menores fuera del refugio</h3>
          {overduePasses.map((p) => {
            const child = people.find((x) => x.id === p.childId);
            return (
              <div className="verify-row fail blink" key={p.id}>
                <span className="name">{child?.name}</span>
                <span className="detail">debió regresar a las {p.expectedReturnTime} · salió con {p.authorizedAdult} ({p.destination})</span>
                {can('pass.manage') && <button className="btn-sm btn-confirm" onClick={() => confirmReturn(p.id)}>↩️ Confirmar regreso</button>}
              </div>
            );
          })}
        </div>
      )}

      {showForm && can('census.add') && (
        <div className="panel">
          <h3 className="panel-title">{editing ? '✏️ Editar ficha' : '➕ Nueva ficha'}</h3>
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ gridColumn: 'span 2' }}><label>Nombre completo</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></div>
              <div className="field"><label>Edad</label><input type="number" inputMode="numeric" min="0" max="120" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} /></div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Cédula (C.I.) — 🔍 busca el nombre en el CNE</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select value={cedulaLookup.nac} onChange={(e) => setCedulaLookup((s) => ({ ...s, nac: e.target.value }))} style={{ flex: '0 0 58px' }}>
                    <option>V</option><option>E</option>
                  </select>
                  <input inputMode="numeric" value={form.ci} onChange={(e) => setForm({ ...form, ci: e.target.value })} placeholder="12345678" style={{ flex: 1 }} />
                  <button type="button" className="btn-ghost" onClick={buscarCedula} disabled={cedulaLookup.loading} title="Autocompletar nombre desde el CNE" style={{ flex: '0 0 auto', padding: '0 12px' }}>
                    {cedulaLookup.loading ? '…' : '🔍'}
                  </button>
                </div>
                {cedulaLookup.msg && (
                  <div style={{ marginTop: 5, fontSize: '0.72rem', color: cedulaLookup.ok ? 'var(--low)' : 'var(--critical)' }}>{cedulaLookup.msg}</div>
                )}
              </div>
              <div className="field"><label>Sexo</label><select value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>{SEXES.map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="field"><label>Afectación</label><select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div className="field" style={{ gridColumn: 'span 2' }}><label>Medicación específica</label><input value={form.medication} onChange={(e) => setForm({ ...form, medication: e.target.value })} placeholder='Ej: Losartán 50mg, o "Ninguna"' /></div>
              <div className="field"><label>Parroquia</label><select value={form.parish} onChange={(e) => setForm({ ...form, parish: e.target.value })}>{PARISHES.map((p) => <option key={p}>{p}</option>)}</select></div>
              <div className="field"><label>Presencia</label><select value={form.presence} onChange={(e) => setForm({ ...form, presence: e.target.value })}>{PRESENCE.map((p) => <option key={p}>{p}</option>)}</select></div>
              <div className="field"><label>Escolaridad (menores)</label><select value={form.schooling} onChange={(e) => setForm({ ...form, schooling: e.target.value })}>{SCHOOLING.map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="field">
                <label>Foto de Perfil 👤</label>
                <input type="file" accept="image/*" capture="user" onChange={(e) => handlePhotoChange(e, 'photo')} />
                {form.photo && <img src={form.photo} alt="Vista previa" style={{ width: 50, height: 50, borderRadius: '50%', objectFit: 'cover', marginTop: 8, border: '1px solid var(--border-strong)' }} />}
              </div>
              <div className="field">
                <label>Escanear Cédula (C.I.) 📇</label>
                <input type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, 'ci_photo')} />
                {form.ci_photo && <img src={form.ci_photo} alt="Vista previa" style={{ height: 40, borderRadius: 4, objectFit: 'cover', marginTop: 8, border: '1px solid var(--border-strong)' }} />}
              </div>
            </div>
            <button type="submit" className="btn-primary">{editing ? 'Guardar cambios' : 'Registrar en el censo'}</button>
          </form>
        </div>
      )}

      {D.medicalAlerts.length > 0 && (
        <div className="panel">
          <h3 className="panel-title">🚑 Alertas de salud (medicina + toma diaria)</h3>
          {D.medicalAlerts.map((p) => {
            const st = medicineStatusFor(p);
            const dose = medDoseToday(p.id);
            const shortage = st && (!st.found || st.stock <= 0 || st.low);
            return (
              <div className={`verify-row ${shortage ? 'fail' : 'ok'}`} key={p.id} style={{ flexWrap: 'wrap' }}>
                <span className="name">{p.name} ({p.age})</span>
                <span className="detail">{p.condition} · 💊 {p.medication}</span>
                {st && (st.found && st.stock > 0 && !st.low
                  ? <span className="badge adquirido" style={{ textTransform: 'none' }}>✓ En stock ({st.stock})</span>
                  : <span className="missing">⚠ {st.label}</span>)}
                {shortage && can('req.add') && !required[p.id] && (
                  <button className="btn-sm btn-edit" onClick={() => { requireMedicine(p.medication); setRequired((prev) => ({ ...prev, [p.id]: true })); }}>➕ Requerir</button>
                )}
                {can('meds.log') && (
                  dose
                    ? <span className="badge adquirido" style={{ textTransform: 'none' }}>✓ Tomado hoy {dose.time} (por {dose.by})</span>
                    : <button className="btn-sm btn-confirm" onClick={() => {
                        const res = registerMedDose(p.id);
                        if (!res.ok) window.alert(`⚠️ Esta medicación ya fue entregada hoy a las ${res.existing.time} por ${res.existing.by}. Evita la sobredosis.`);
                      }}>💊 Registrar Toma de Hoy</button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="panel">
        <h3 className="panel-title">🚸 Pases de Salida de Menores {activePasses.length > 0 && `(${activePasses.length} fuera)`}</h3>
        {can('pass.manage') && (
          passForm ? (
            <form className="form-row" style={{ marginBottom: 14 }} onSubmit={(e) => {
              e.preventDefault();
              const f = e.target;
              addExitPass({ childId: passForm.childId, authorizedAdult: f.adult.value, destination: f.dest.value, expectedReturnTime: f.ret.value });
              setPassForm(null);
            }}>
              <div className="field"><label>Menor</label>
                <select value={passForm.childId} onChange={(e) => setPassForm({ childId: e.target.value })}>
                  {minors.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.age})</option>)}
                </select>
              </div>
              <div className="field"><label>Adulto que autoriza/acompaña</label><input name="adult" required placeholder="Nombre del representante" /></div>
              <div className="field"><label>Destino / motivo</label><input name="dest" required placeholder="Ej: consulta médica" /></div>
              <div className="field"><label>Hora esperada de regreso</label><input name="ret" type="time" required /></div>
              <button type="submit" className="btn-primary" style={{ alignSelf: 'end' }}>Registrar salida</button>
            </form>
          ) : (
            minors.length > 0 && <button className="btn-ghost" style={{ marginBottom: 12 }} onClick={() => setPassForm({ childId: minors[0].id })}>+ Registrar salida de un menor</button>
          )
        )}
        {activePasses.length === 0 ? <p className="empty-state">Todos los menores están dentro del refugio. ✅</p>
          : activePasses.map((p) => {
            const child = people.find((x) => x.id === p.childId);
            const overdue = overduePasses.some((o) => o.id === p.id);
            return (
              <div className={`verify-row ${overdue ? 'fail blink' : ''}`} key={p.id} style={!overdue ? { borderColor: 'var(--medium-border)', background: 'var(--medium-bg)' } : {}}>
                <span className="name">{child?.name}</span>
                <span className="detail">salió {p.outTime} con {p.authorizedAdult} → {p.destination} · regresa {p.expectedReturnTime}</span>
                {can('pass.manage') && <button className="btn-sm btn-confirm" onClick={() => confirmReturn(p.id)}>↩️ Confirmar Regreso</button>}
              </div>
            );
          })}
      </div>

      <div className="panel">
        <h3 className="panel-title">📇 Registro ({filtered.length}) · 🎁 {kits.length} kit(s) entregados</h3>
        <input className="search-input" placeholder="Buscar por nombre, C.I., condición..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Nombre</th><th>Edad</th><th>C.I.</th><th>Presencia</th><th>Escolaridad</th><th>Afectación</th><th /></tr></thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} style={p.presence === 'Egresado' ? { opacity: 0.45 } : {}}>
                  <td style={{ fontWeight: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--border-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0, fontSize: '0.8rem' }}>
                        {p.photo ? <img src={p.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '👤'}
                      </span>
                      <div>
                        <div>{p.name}</div>
                        {p.ci_photo && <a href={p.ci_photo} target="_blank" rel="noreferrer" style={{ fontSize: '0.7rem', color: 'var(--accent)', textDecoration: 'underline', fontWeight: 'normal' }}>Ver C.I. 📇</a>}
                      </div>
                    </div>
                  </td>
                  <td>{p.age}</td>
                  <td>{p.ci}</td>
                  <td>
                    {can('census.presence') ? (
                      <select className="select" value={p.presence || 'Presente'} onChange={(e) => updatePerson(p.id, { presence: e.target.value })}>
                        {PRESENCE.map((x) => <option key={x}>{x}</option>)}
                      </select>
                    ) : (p.presence || 'Presente')}
                  </td>
                  <td style={{ fontSize: '0.8rem' }}>{p.age < 18 ? (p.schooling || '—') : '—'}</td>
                  <td>{p.condition === 'Ninguna' ? <span style={{ color: 'var(--text-3)' }}>—</span> : <span className="badge critico" style={{ textTransform: 'none' }}>{p.condition}</span>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {can('census.edit') && <button className="btn-sm btn-edit" onClick={() => startEdit(p)}>✏️</button>}{' '}
                    {can('census.edit') && (kitForm?.personId === p.id ? null : <button className="btn-sm btn-edit" title="Registrar entrega de kit" onClick={() => setKitForm({ personId: p.id })}>🎁</button>)}{' '}
                    {canDelete && <button className="btn-sm btn-delete" onClick={() => { if (window.confirm(`¿Eliminar la ficha de "${p.name}"?`)) deletePerson(p.id); }}>🗑️</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {kitForm && (
          <form style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }} onSubmit={(e) => {
            e.preventDefault();
            registerKit({ personId: kitForm.personId, description: e.target.kitdesc.value });
            setKitForm(null);
          }}>
            <span className="filter-lbl" style={{ alignSelf: 'center' }}>🎁 Kit para <b>{(people.find((x) => x.id === kitForm.personId) || {}).name}</b>:</span>
            <input name="kitdesc" required placeholder="Ej: Kit de aseo mensual (jabón, crema dental, champú)" style={{ flex: 1, minWidth: 220, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 8, padding: '9px 12px' }} />
            <button type="submit" className="btn-primary">Registrar entrega</button>
            <button type="button" className="btn-ghost" onClick={() => setKitForm(null)}>✕</button>
          </form>
        )}
      </div>
    </>
  );
}
