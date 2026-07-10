import { useState } from 'react';
import * as XLSX from 'xlsx';
import pb from '../pocketbase';
import { useArocha } from '../context/ArochaContext';
import { CENSUS_FIELDS, heuristicMapping, detectTable, rowsToPeople } from '../utils/importExcel';

/**
 * Importador de Excel al censo. Flujo:
 *  1) Elegir archivo (.xlsx/.xls/.csv) → deteccion de encabezados
 *  2) Mapeo columna→campo: heuristica local automatica + boton "Mapear con IA"
 *  3) Vista previa e importacion masiva con dedupe por cedula
 */
export default function ImportExcel({ onClose }) {
  const { addPeopleBulk } = useArocha();
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState([]);
  const [dataRows, setDataRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [aiState, setAiState] = useState('idle'); // idle | loading | done | error
  const [aiMsg, setAiMsg] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(''); setResult(null); setAiState('idle'); setAiMsg('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      const { headers: hs, dataRows: dr } = detectTable(rows);
      if (!hs.length || !dr.length) {
        setError('No se encontró una tabla con encabezados y filas en la primera hoja.');
        return;
      }
      setFileName(file.name);
      setHeaders(hs);
      setDataRows(dr);
      setMapping(heuristicMapping(hs));
    } catch (err) {
      setError(`No se pudo leer el archivo: ${err.message}`);
    }
  };

  const mapWithAI = async () => {
    setAiState('loading'); setAiMsg('');
    try {
      const sample = dataRows.slice(0, 5).map((r) => r.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : String(c).slice(0, 60))));
      const res = await fetch('/api/arocha/import-map', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token || '' },
        body: JSON.stringify({ headers, rows: sample }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setMapping(data.mapping);
      setAiState('done');
      setAiMsg('✅ Columnas mapeadas con IA — revisa y ajusta si hace falta.');
    } catch (err) {
      setAiState('error');
      setAiMsg(`⚠️ IA no disponible (${err.message}). Se mantiene el mapeo automático local.`);
    }
  };

  const { people: previewPeople, invalid } = headers.length
    ? rowsToPeople(headers, dataRows, mapping)
    : { people: [], invalid: 0 };

  const doImport = () => {
    if (!previewPeople.length) return;
    if (!window.confirm(`Se importarán ${previewPeople.length} persona(s) al censo (los duplicados por cédula se omiten). ¿Continuar?`)) return;
    const r = addPeopleBulk(previewPeople);
    setResult(r);
  };

  const mappedCount = Object.values(mapping).filter((f) => f !== 'ignorar').length;

  return (
    <div className="panel" style={{ borderLeft: '4px solid var(--accent)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h3 className="panel-title" style={{ margin: 0 }}>📄 Importar censo desde Excel</h3>
        <button className="btn-ghost btn-sm" onClick={onClose}>✕ Cerrar</button>
      </div>
      <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', marginBottom: 14 }}>
        Carga el Excel rudimentario de la institución (.xlsx, .xls o .csv). El sistema detecta las columnas,
        las mapea a los campos del censo (puedes pedirle a la IA que lo haga) y omite duplicados por cédula.
      </p>

      {/* Paso 1: archivo */}
      <div className="field">
        <label>1. Archivo Excel</label>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} />
        {fileName && <div style={{ fontSize: '0.76rem', color: 'var(--low)', marginTop: 4 }}>✓ {fileName} — {dataRows.length} fila(s) de datos, {headers.length} columna(s)</div>}
      </div>
      {error && <div className="badge critico" style={{ display: 'block', padding: 10, textTransform: 'none', marginBottom: 10 }}>{error}</div>}

      {headers.length > 0 && !result && (
        <>
          {/* Paso 2: mapeo */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '14px 0 8px', flexWrap: 'wrap', gap: 8 }}>
            <b style={{ fontSize: '0.9rem' }}>2. Mapeo de columnas ({mappedCount} de {headers.length} usadas)</b>
            <button className="btn-ghost btn-sm" onClick={mapWithAI} disabled={aiState === 'loading'}>
              {aiState === 'loading' ? '🤖 Analizando…' : '🤖 Mapear con IA'}
            </button>
          </div>
          {aiMsg && <div style={{ fontSize: '0.78rem', color: aiState === 'error' ? 'var(--medium)' : 'var(--low)', marginBottom: 8 }}>{aiMsg}</div>}
          <div className="table-wrap" style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="data">
              <thead><tr><th>Columna del Excel</th><th>Ejemplo</th><th>Campo del censo</th></tr></thead>
              <tbody>
                {headers.map((h, i) => (
                  <tr key={`${h}-${i}`}>
                    <td style={{ fontWeight: 600 }}>{h}</td>
                    <td style={{ fontSize: '0.78rem', color: 'var(--text-3)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {String(dataRows[0]?.[i] ?? '')}
                    </td>
                    <td>
                      <select
                        value={mapping[h] || 'ignorar'}
                        onChange={(e) => setMapping((m) => ({ ...m, [h]: e.target.value }))}
                        style={{ width: '100%', maxWidth: 260 }}
                      >
                        {CENSUS_FIELDS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Paso 3: preview e importar */}
          <b style={{ fontSize: '0.9rem', display: 'block', margin: '16px 0 8px' }}>3. Vista previa ({previewPeople.length} válidas{invalid ? ` · ${invalid} sin nombre se omiten` : ''})</b>
          <div className="table-wrap" style={{ maxHeight: 200, overflowY: 'auto' }}>
            <table className="data">
              <thead><tr><th>Nombre</th><th>C.I.</th><th>Edad</th><th>Sexo</th><th>Teléfono</th><th>Condición</th></tr></thead>
              <tbody>
                {previewPeople.slice(0, 5).map((p, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td>{p.ci || '—'}</td>
                    <td>{p.age || '—'}</td>
                    <td>{p.sex || '—'}</td>
                    <td>{p.phone || '—'}</td>
                    <td style={{ fontSize: '0.78rem' }}>{p.condition || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn-primary" style={{ marginTop: 14, width: '100%' }} onClick={doImport} disabled={!previewPeople.length}>
            📥 Importar {previewPeople.length} persona(s) al censo
          </button>
        </>
      )}

      {result && (
        <div className="verify-row ok" style={{ marginTop: 12 }}>
          <span className="name">✅ Importación completada</span>
          <span className="detail">{result.added} agregada(s) · {result.skipped} duplicada(s) omitida(s)</span>
          <button className="btn-sm btn-confirm" onClick={onClose}>Ver censo</button>
        </div>
      )}
    </div>
  );
}
