import { useState, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { SEXES, CONDITIONS, PRESENCE, SCHOOLING, EMPLOYMENT, SKILL_CLUSTERS } from '../data/mockData';
import VenezuelaSelectors from '../components/VenezuelaSelectors';
import ImportExcel from '../components/ImportExcel';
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

const EMPTY = { name: '', age: '', ci: '', rif: '', email: '', phone: '', sex: SEXES[0], marital_status: 'Soltero/a', last_company_worked: '', condition: 'Ninguna', medication: 'Ninguna', state: 'Miranda', municipality: 'Sucre', parish: 'Petare', presence: 'Presente', schooling: 'No aplica', employment: 'No aplica', skills: 'Sin experiencia técnica', photo: '', ci_photo: '', isUnaccompanied: false, isFhh: false };

export default function Census() {
  const {
    people, demographics, addPerson, updatePerson, deletePerson, can, canDelete,
    medicineStatusFor, requireMedicine, medDoseToday, registerMedDose,
    exitPasses, addExitPass, confirmReturn, overduePasses, registerKit, kits,
    role,
  } = useArocha();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [query, setQuery] = useState('');
  const [required, setRequired] = useState({});
  const [passForm, setPassForm] = useState(null); // { childId }
  const [kitForm, setKitForm] = useState(null); // { personId }
  const [cedulaLookup, setCedulaLookup] = useState({ nac: 'V', loading: false, msg: '', ok: false });
  const [redAyudaAlert, setRedAyudaAlert] = useState(null);
  const [redAyudaSearchQuery, setRedAyudaSearchQuery] = useState('');
  const [redAyudaSearchLoading, setRedAyudaSearchLoading] = useState(false);
  const [redAyudaSearchResults, setRedAyudaSearchResults] = useState(null);

  const handleRedAyudaSearch = async (e) => {
    e.preventDefault();
    if (!redAyudaSearchQuery.trim()) return;
    setRedAyudaSearchLoading(true);
    setRedAyudaSearchResults(null);
    try {
      const isDigits = /^\d+$/.test(redAyudaSearchQuery.trim());
      const param = isDigits ? `cedula=${redAyudaSearchQuery.trim()}` : `query=${encodeURIComponent(redAyudaSearchQuery.trim())}`;
      const res = await fetch(`/api/redayuda?${param}`);
      const data = await res.json();
      if (res.ok && data.results) {
        setRedAyudaSearchResults(data.results);
      } else {
        window.alert(`⚠️ Error: ${data.error || 'No se pudo consultar la red.'}`);
      }
    } catch (err) {
      window.alert(`⚠️ Error de conexión: ${err.message}`);
    } finally {
      setRedAyudaSearchLoading(false);
    }
  };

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
    setRedAyudaAlert(null);
    try {
      let d = null;

      // 1. Intentar endpoint local / serverless
      try {
        const r = await fetch(`/api/cedula?nacionalidad=${cedulaLookup.nac}&cedula=${digits}`);
        if (r.ok) {
          const contentType = r.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            d = await r.json();
          }
        }
      } catch (err) {
        console.warn('Falla en /api/cedula local:', err);
      }

      // 2. Fallback a la API de producción desplegada en Vercel
      if (!d || d.status !== 200) {
        try {
          const rProd = await fetch(`https://arocha.vercel.app/api/cedula?nacionalidad=${cedulaLookup.nac}&cedula=${digits}`);
          if (rProd.ok) {
            d = await rProd.json();
          }
        } catch (_errProd) {}
      }

      // 3. Fallback directo a Cedula.com.ve API usando las credenciales actualizadas (con proxy CORS si el navegador lo bloquea)
      if (!d || d.status !== 200) {
        try {
          const targetUrl = `https://api.cedula.com.ve/api/v1?app_id=9354&token=5a34b11edc91ba134780588f1e7ad3a2&nacionalidad=${cedulaLookup.nac}&cedula=${digits}`;
          let directRes = await fetch(targetUrl).catch(() => null);
          if (!directRes || !directRes.ok) {
            directRes = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`).catch(() => null);
          }

          if (directRes && directRes.ok) {
            const directJson = await directRes.json();
            if (directJson && !directJson.error && directJson.data) {
              const data = directJson.data;
              const fullName = [data.primer_nombre, data.segundo_nombre, data.primer_apellido, data.segundo_apellido]
                .filter(Boolean)
                .join(' ')
                .toUpperCase();

              let calculatedAge = null;
              if (data.fecha_nac) {
                const birth = new Date(data.fecha_nac);
                if (!isNaN(birth.getTime())) {
                  const today = new Date();
                  let age = today.getFullYear() - birth.getFullYear();
                  const m = today.getMonth() - birth.getMonth();
                  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
                  calculatedAge = age;
                }
              }

              const cne = data.cne || {};
              d = {
                status: 200,
                nombre: fullName,
                cedula: `${data.nacionalidad || cedulaLookup.nac}-${digits}`,
                sexo: data.sexo || '',
                edad: calculatedAge,
                rif: data.rif || '',
                estado: cne.estado || data.estado || '',
                municipio: cne.municipio || data.municipio || '',
                parroquia: cne.parroquia || data.parroquia || '',
                centro: cne.centro_electoral || cne.centro || ''
              };
            }
          }
        } catch (directErr) {
          console.error('Error al consultar Cedula.com.ve directamente:', directErr);
        }
      }

      if (d && d.status === 200) {
        setForm((f) => ({ 
          ...f, 
          name: d.nombre, 
          ci: d.cedula || `${cedulaLookup.nac}-${digits}`,
          sex: d.sexo || f.sex,
          age: d.edad !== undefined && d.edad !== null && String(d.edad) !== '' ? String(d.edad) : f.age,
          rif: d.rif || f.rif,
          last_company_worked: d.last_company_worked || f.last_company_worked,
          marital_status: d.marital_status || f.marital_status || 'Soltero/a',
          phone: d.phone || f.phone,
          email: d.email || f.email,
        }));
        setCedulaLookup((s) => ({ ...s, loading: false, ok: true, msg: `✓ ${d.nombre}${d.estado ? ` · ${d.estado}` : ''}` }));
        
        // Consultar RedAyuda en segundo plano
        try {
          const raRes = await fetch(`/api/redayuda?cedula=${digits}`);
          const raData = await raRes.json();
          if (raRes.ok && raData.ok && Array.isArray(raData.results) && raData.results.length > 0) {
            const match = raData.results[0];
            setRedAyudaAlert({
              type: match.record_type,
              name: match.person_name,
              hospital: match.hospital,
              city: match.city,
              detail: match.detail,
              contacto: match.contacto,
              source: match.source_name
            });
          }
        } catch (raErr) {
          console.error('Error al consultar RedAyuda:', raErr);
        }
      } else {
        setCedulaLookup((s) => ({ ...s, loading: false, ok: false, msg: `⚠ ${d?.error || 'No se pudo consultar la cédula.'}` }));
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
    setForm(EMPTY);
    setEditing(null);
    setShowForm(false);
    setRedAyudaAlert(null);
    setCedulaLookup((s) => ({ ...s, msg: '', ok: false }));
  };

  const clearForm = () => {
    setForm(EMPTY);
    setEditing(null);
    setRedAyudaAlert(null);
    setCedulaLookup({ nac: 'V', loading: false, msg: '', ok: false });
  };
  const startEdit = (p) => {
    setEditing(p.id);
    setForm({
      name: p.name,
      age: p.age,
      ci: p.ci,
      rif: p.rif || '',
      email: p.email || '',
      phone: p.phone || '',
      sex: p.sex,
      marital_status: p.marital_status || 'Soltero/a',
      last_company_worked: p.last_company_worked || '',
      condition: p.condition,
      medication: p.medication,
      state: p.state || 'Miranda',
      municipality: p.municipality || 'Sucre',
      parish: p.parish || 'Petare',
      presence: p.presence || 'Presente',
      schooling: p.schooling || 'No aplica',
      employment: p.employment || 'No aplica',
      skills: p.skills || 'Sin experiencia técnica',
      photo: p.photo || '',
      ci_photo: p.ci_photo || '',
      isUnaccompanied: p.isUnaccompanied || false,
      isFhh: p.isFhh || false,
    });
    setShowForm(true);
    setRedAyudaAlert(null);
    setCedulaLookup((s) => ({ ...s, msg: '', ok: false }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exportCensus = () => exportToCSV(people, [
    { key: 'name', label: 'Nombre Completo' }, { key: 'age', label: 'Edad' },
    { key: 'ci', label: 'Cédula (C.I.)' }, { key: 'rif', label: 'RIF' }, { key: 'sex', label: 'Sexo' },
    { key: 'marital_status', label: 'Estado Civil' }, { key: 'phone', label: 'Teléfono' }, { key: 'email', label: 'Correo' },
    { key: 'last_company_worked', label: 'Último Empleo / Empresa' },
    { key: 'condition', label: 'Afectación Médica' }, { key: 'medication', label: 'Medicación' },
    { key: 'state', label: 'Estado' }, { key: 'municipality', label: 'Municipio' }, { key: 'parish', label: 'Parroquia' }, { key: 'presence', label: 'Presencia' },
    { key: 'schooling', label: 'Escolaridad' },
  ], 'censo-damnificados');

  const exportCensusExcel = () => exportToExcel(people, [
    { key: 'name', label: 'Nombre Completo' }, { key: 'age', label: 'Edad' },
    { key: 'ci', label: 'Cédula (C.I.)' }, { key: 'rif', label: 'RIF' }, { key: 'sex', label: 'Sexo' },
    { key: 'marital_status', label: 'Estado Civil' }, { key: 'phone', label: 'Teléfono' }, { key: 'email', label: 'Correo' },
    { key: 'last_company_worked', label: 'Último Empleo / Empresa' },
    { key: 'condition', label: 'Afectación Médica' }, { key: 'medication', label: 'Medicación' },
    { key: 'state', label: 'Estado' }, { key: 'municipality', label: 'Municipio' }, { key: 'parish', label: 'Parroquia' }, { key: 'presence', label: 'Presencia' },
    { key: 'schooling', label: 'Escolaridad' },
  ], 'censo-damnificados');

  const minors = people.filter((p) => p.age < 18 && p.presence !== 'Egresado');
  const activePasses = exitPasses.filter((p) => p.status === 'Fuera');
  const D = demographics;

  if (role === 'regular') {
    return (
      <>
        <div className="page-head">
          <div>
            <h1 className="page-title">🧑‍🤝‍🧑 Personas Protegidas</h1>
            <p className="page-sub">Información de protección y asistencia humanitaria.</p>
          </div>
        </div>

        <div className="panel" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-2)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: '3rem', lineHeight: 1 }}>🔒</span>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>Acceso Restringido</h3>
          <p style={{ maxWidth: 460, margin: '0 auto', fontSize: '0.9rem', lineHeight: 1.5 }}>
            Tu usuario tiene asignado el rol <b>Regular</b>. Por razones de seguridad y privacidad de datos, no tienes permisos para registrar personas ni visualizar el censo.
          </p>
          <p style={{ maxWidth: 460, margin: '0 auto', fontSize: '0.82rem', color: 'var(--text-3)' }}>
            Si eres personal de gestión o colaborador del refugio, solicita a un administrador que promueva tu cuenta al rol correspondiente.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🧑‍🤝‍🧑 Personas Protegidas</h1>
          <p className="page-sub">{D.total} activos · {D.presentCount} presentes hoy · {D.unschooledMinors.length} menor(es) sin escuela.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-ghost" onClick={exportCensus}>📥 Exportar CSV</button>
          <button className="btn-ghost" onClick={exportCensusExcel}>📥 Exportar Excel</button>
          {can('census.add') && (
            <button className="btn-ghost" onClick={() => setShowImport(!showImport)}>
              {showImport ? '✕ Cerrar importador' : '📄 Importar Excel'}
            </button>
          )}
          {can('census.add') && (
            <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(EMPTY); setRedAyudaAlert(null); setCedulaLookup((s) => ({ ...s, msg: '', ok: false })); }}>
              {showForm ? '✕ Cerrar' : '+ Registrar persona'}
            </button>
          )}
        </div>
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        <div className="stat-card"><span className="ico">🧑‍🤝‍🧑</span><div className="num">{D.total}</div><div className="lbl">Activos ({D.presentCount} presentes)</div><div className="extra">♀ {D.female} · ♂ {D.male}</div></div>
        <div className="stat-card"><span className="ico">🧒</span><div className="num">{D.kids}</div><div className="lbl">Niños (0-12)</div><div className="extra">{D.teens} adol. · {D.toddlers} bebés ≤3</div></div>
        <div className="stat-card" style={{ cursor: 'pointer' }}><span className="ico">⚠️</span><div className="num" style={{ color: D.uascCount > 0 ? 'var(--critical)' : 'var(--low)' }}>{D.uascCount}</div><div className="lbl">Menores No Acompañados</div><div className="extra">Tasa UASC: {D.uascPct.toFixed(0)}%</div></div>
        <div className="stat-card" style={{ cursor: 'pointer' }}><span className="ico">👩‍👧‍👦</span><div className="num" style={{ color: D.fhhCount > 0 ? 'var(--accent)' : 'var(--low)' }}>{D.fhhCount}</div><div className="lbl">Jefas de Hogar (FHH)</div><div className="extra">Tasa FHH: {D.fhhPct.toFixed(0)}%</div></div>
        <div className="stat-card"><span className="ico">🎒</span><div className="num" style={{ color: D.unschooledMinors.length ? 'var(--critical)' : 'var(--low)' }}>{D.unschooledMinors.length}</div><div className="lbl">Desescolarizados</div><div className="extra">coordinar tutoría</div></div>
        <div className="stat-card"><span className="ico">🚑</span><div className="num" style={{ color: D.medicalAlerts.length ? 'var(--critical)' : 'var(--low)' }}>{D.medicalAlerts.length}</div><div className="lbl">Alertas médicas</div><div className="extra">con medicamentos</div></div>
      </div>

      {showImport && can('census.add') && <ImportExcel onClose={() => setShowImport(false)} />}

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
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Cédula (C.I.) — 🔍 busca el nombre en el CNE</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select value={cedulaLookup.nac} onChange={(e) => setCedulaLookup((s) => ({ ...s, nac: e.target.value }))} style={{ flex: '0 0 58px' }}>
                    <option>V</option><option>E</option>
                  </select>
                  <input 
                    inputMode="numeric" 
                    value={form.ci} 
                    onChange={(e) => setForm({ ...form, ci: e.target.value })} 
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscarCedula(); } }}
                    placeholder="12345678" 
                    style={{ flex: 1 }} 
                    autoFocus 
                  />
                  <button type="button" className="btn-ghost" onClick={buscarCedula} disabled={cedulaLookup.loading} title="Autocompletar nombre desde el CNE" style={{ flex: '0 0 auto', padding: '0 12px' }}>
                    {cedulaLookup.loading ? '…' : '🔍'}
                  </button>
                </div>
                {cedulaLookup.msg && (
                  <div style={{ marginTop: 5, fontSize: '0.72rem', color: cedulaLookup.ok ? 'var(--low)' : 'var(--critical)' }}>{cedulaLookup.msg}</div>
                )}
                {redAyudaAlert && (
                  <div style={{ marginTop: 10, padding: 10, borderRadius: 'var(--radius-sm)', background: 'rgba(217, 83, 79, 0.1)', border: '1px solid var(--critical)', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: 4, color: 'var(--text-1)' }}>
                    <div style={{ fontWeight: 'bold', color: 'var(--critical)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      ⚠️ ALERTA REDAYUDA: {redAyudaAlert.type === 'paciente_hospitalizado' ? 'Paciente Hospitalizado Localizado' : 'Persona Buscada / Desaparecida'}
                    </div>
                    <div style={{ marginTop: 2 }}>
                      <b>Nombre:</b> {redAyudaAlert.name} <br/>
                      {redAyudaAlert.hospital && <><b>Centro de Salud:</b> {redAyudaAlert.hospital} ({redAyudaAlert.city})<br/></>}
                      <b>Detalle:</b> {redAyudaAlert.detail} <br/>
                      {redAyudaAlert.contacto && <><b>Contacto:</b> {redAyudaAlert.contacto}<br/></>}
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-3)' }}>Fuente: {redAyudaAlert.source}</span>
                    </div>
                  </div>
                )}
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}><label>Nombre completo</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="field"><label>Edad</label><input type="number" inputMode="numeric" min="0" max="120" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} /></div>
              <div className="field"><label>Sexo</label><select value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>{SEXES.map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="field"><label>Afectación</label><select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div className="field" style={{ gridColumn: 'span 2' }}><label>Correo electrónico (para notificaciones)</label><input type="email" inputMode="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="correo@ejemplo.com (opcional)" /></div>
              <div className="field"><label>RIF</label><input value={form.rif} onChange={(e) => setForm({ ...form, rif: e.target.value.toUpperCase() })} placeholder="Ej: V308211645" /></div>
              <div className="field"><label>Teléfono de contacto</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Ej: 04121234567" /></div>
              <div className="field"><label>Estado Civil</label><select value={form.marital_status} onChange={(e) => setForm({ ...form, marital_status: e.target.value })}><option>Soltero/a</option><option>Casado/a</option><option>Divorciado/a</option><option>Viudo/a</option><option>Unión Libre</option><option>No aplica/Menor</option></select></div>
              <div className="field" style={{ gridColumn: 'span 2' }}><label>Último Empleo / Empresa</label><input value={form.last_company_worked} onChange={(e) => setForm({ ...form, last_company_worked: e.target.value.toUpperCase() })} placeholder="Ej: Ubii Pagos, C.A." /></div>
              <div className="field" style={{ gridColumn: 'span 2' }}><label>Medicación específica</label><input value={form.medication} onChange={(e) => setForm({ ...form, medication: e.target.value })} placeholder='Ej: Losartán 50mg, o "Ninguna"' /></div>
              <VenezuelaSelectors
                stateValue={form.state}
                municipalityValue={form.municipality}
                parishValue={form.parish}
                onChange={({ state, municipality, parish }) => setForm({ ...form, state, municipality, parish })}
              />
              <div className="field"><label>Presencia</label><select value={form.presence} onChange={(e) => setForm({ ...form, presence: e.target.value })}>{PRESENCE.map((p) => <option key={p}>{p}</option>)}</select></div>
              <div className="field"><label>Escolaridad (menores)</label><select value={form.schooling} onChange={(e) => setForm({ ...form, schooling: e.target.value })}>{SCHOOLING.map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="field"><label>Situación de empleo</label><select value={form.employment} onChange={(e) => setForm({ ...form, employment: e.target.value })}>{EMPLOYMENT.map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="field"><label>Habilidad / oficio (brigadas)</label><select value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })}>{SKILL_CLUSTERS.map((s) => <option key={s}>{s}</option>)}</select></div>
              {form.age && Number(form.age) < 18 && (
                <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0' }}>
                  <input type="checkbox" id="isUnaccompanied" checked={form.isUnaccompanied || false} onChange={(e) => setForm({ ...form, isUnaccompanied: e.target.checked })} style={{ width: 'auto', minHeight: 'auto', marginBottom: 0 }} />
                  <label htmlFor="isUnaccompanied" style={{ marginBottom: 0, fontWeight: 500, cursor: 'pointer' }}>🧒 Menor no acompañado o separado (UASC)</label>
                </div>
              )}
              {form.sex === 'Femenino' && (
                <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0' }}>
                  <input type="checkbox" id="isFhh" checked={form.isFhh || false} onChange={(e) => setForm({ ...form, isFhh: e.target.checked })} style={{ width: 'auto', minHeight: 'auto', marginBottom: 0 }} />
                  <label htmlFor="isFhh" style={{ marginBottom: 0, fontWeight: 500, cursor: 'pointer' }}>👩 Jefa de hogar / Madre soltera (FHH)</label>
                </div>
              )}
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
            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              <button type="submit" className="btn-primary" style={{ flex: 1 }}>{editing ? 'Guardar cambios' : 'Registrar en el censo'}</button>
              <button type="button" className="btn-ghost" onClick={clearForm} style={{ flex: '0 0 auto', padding: '0 18px' }} title="Limpiar datos">🧹 Limpiar</button>
            </div>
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
                  <button className="btn-sm btn-edit" onClick={() => { requireMedicine(p.medication, p); setRequired((prev) => ({ ...prev, [p.id]: true })); }}>➕ Requerir</button>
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
        <h3 className="panel-title">🏥 Buscador Humanitario (RedAyuda / Hospitales de Venezuela)</h3>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginBottom: 12 }}>
          Busca personas por nombre o cédula en la red federada y en el padrón de hospitales venezolanos para ubicar familiares o verificar alertas.
        </p>
        <form style={{ display: 'flex', gap: 8, marginBottom: 14 }} onSubmit={handleRedAyudaSearch}>
          <input
            style={{ flex: 1, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 8, padding: '9px 12px' }}
            placeholder="Escribe el nombre o cédula a buscar (ej: José Pérez o 12345678)..."
            value={redAyudaSearchQuery}
            onChange={(e) => setRedAyudaSearchQuery(e.target.value)}
          />
          <button type="submit" className="btn-primary" disabled={redAyudaSearchLoading}>
            {redAyudaSearchLoading ? 'Buscando...' : '🔍 Buscar'}
          </button>
        </form>

        {redAyudaSearchResults && (
          <div>
            {redAyudaSearchResults.length === 0 ? (
              <p className="empty-state">No se encontraron registros de esta persona en la red humanitaria. ✅</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {redAyudaSearchResults.map((r) => (
                  <div key={r.id} className="verify-row ok" style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 12, gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>🧑 {r.person_name}</span>
                      <span className={`badge ${r.record_type === 'paciente_hospitalizado' ? 'adquirido' : 'critico'}`} style={{ textTransform: 'none' }}>
                        {r.record_type === 'paciente_hospitalizado' ? '🏥 Hospitalizado' : '🚨 Desaparecido'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}>
                      {r.cedula && <span><b>Cédula:</b> {r.cedula} · </span>}
                      {r.hospital && <span><b>Centro de Salud:</b> {r.hospital} ({r.city}) · </span>}
                      <span><b>Estatus:</b> {r.status}</span>
                    </div>
                    <p style={{ fontSize: '0.8rem', margin: '4px 0 0 0', color: 'var(--text-1)' }}>
                      📝 {r.detail} {r.contacto && `· Contacto: ${r.contacto}`}
                    </p>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-3)', alignSelf: 'flex-end', marginTop: 2 }}>
                      Fuente: {r.source_name}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="panel">
        <h3 className="panel-title">📇 Registro ({filtered.length}) · 🎁 {kits.length} kit(s) entregados</h3>
        <input className="search-input" placeholder="Buscar por nombre, C.I., condición..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Nombre / Información de Contacto</th>
                <th>Edad / Est. Civil</th>
                <th>Documentos</th>
                <th>Última Ocupación</th>
                <th>Presencia</th>
                <th>Afectación / Escuela</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} style={p.presence === 'Egresado' ? { opacity: 0.45 } : {}}>
                  <td style={{ fontWeight: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--border-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0, fontSize: '0.8rem' }}>
                        {p.photo ? <img src={p.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '👤'}
                      </span>
                      <div>
                        <div style={{ fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {p.name}
                          {p.isUnaccompanied && <span className="badge critico" style={{ padding: '2px 6px', fontSize: '0.65rem', textTransform: 'none', borderRadius: 4 }} title="Menor no acompañado o separado">🧒 UASC</span>}
                          {p.isFhh && <span className="badge alto" style={{ padding: '2px 6px', fontSize: '0.65rem', textTransform: 'none', borderRadius: 4 }} title="Madre soltera / Jefa de hogar">👩 FHH</span>}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 'normal' }}>
                          📍 {p.parish || 'Petare'} ({p.state || 'Miranda'})
                        </div>
                        {p.phone && <div style={{ fontSize: '0.72rem', color: 'var(--text-2)', fontWeight: 'normal' }}>📞 {p.phone}</div>}
                        {p.email && <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 'normal', fontStyle: 'italic' }}>✉️ {p.email}</div>}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>{p.age} años</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 'normal' }}>{p.marital_status || 'Soltero/a'}</div>
                  </td>
                  <td>
                    <div><b>C.I.:</b> {p.ci}</div>
                    {p.rif && <div style={{ fontSize: '0.72rem', color: 'var(--text-2)', fontWeight: 'normal' }}><b>RIF:</b> {p.rif}</div>}
                    {p.ci_photo && <a href={p.ci_photo} target="_blank" rel="noreferrer" style={{ fontSize: '0.7rem', color: 'var(--accent)', textDecoration: 'underline', fontWeight: 'normal' }}>Ver C.I. 📇</a>}
                  </td>
                  <td style={{ fontSize: '0.8rem', color: p.last_company_worked ? 'var(--text-1)' : 'var(--text-3)' }}>
                    {p.last_company_worked || '—'}
                  </td>
                  <td>
                    {can('census.presence') ? (
                      <select className="select" value={p.presence || 'Presente'} onChange={(e) => updatePerson(p.id, { presence: e.target.value })}>
                        {PRESENCE.map((x) => <option key={x}>{x}</option>)}
                      </select>
                    ) : (p.presence || 'Presente')}
                  </td>
                  <td>
                    <div>{p.condition === 'Ninguna' ? <span style={{ color: 'var(--text-3)' }}>—</span> : <span className="badge critico" style={{ textTransform: 'none' }}>{p.condition}</span>}</div>
                    {p.age < 18 && p.schooling && <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 2 }}>🎒 {p.schooling}</div>}
                  </td>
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
