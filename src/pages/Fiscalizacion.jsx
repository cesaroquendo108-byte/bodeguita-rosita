import { useState, useRef, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { useArocha } from '../context/ArochaContext';

// Genera el data-URL de un QR para un código (memo simple por texto).
function QrImg({ text, size = 88 }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(text, { width: size, margin: 1, color: { dark: '#0b0e13', light: '#ffffff' } })
      .then((u) => { if (alive) setUrl(u); })
      .catch(() => {});
    return () => { alive = false; };
  }, [text, size]);
  return url ? <img src={url} alt={text} width={size} height={size} style={{ borderRadius: 6, background: '#fff' }} /> : <div style={{ width: size, height: size }} />;
}

export default function Fiscalizacion() {
  const { inventory, applyMovement, canMoveInventory } = useArocha();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { code, item }
  const scannerRef = useRef(null);
  const [enteFilter, setEnteFilter] = useState('Todos');

  const stateAssets = useMemo(() => inventory.filter((i) => i.isStateAsset), [inventory]);
  const entes = useMemo(() => ['Todos', ...Array.from(new Set(stateAssets.map((i) => i.ente).filter(Boolean)))], [stateAssets]);
  const filteredAssets = useMemo(
    () => stateAssets.filter((i) => enteFilter === 'Todos' || i.ente === enteFilter),
    [stateAssets, enteFilter],
  );
  const byBarcode = useMemo(() => {
    const m = new Map();
    inventory.forEach((i) => { if (i.barcode) m.set(String(i.barcode).toUpperCase(), i); });
    return m;
  }, [inventory]);

  const stopScan = async () => {
    const s = scannerRef.current;
    if (s) {
      try { await s.stop(); await s.clear(); } catch { /* noop */ }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  const onDecoded = (decodedText) => {
    const code = String(decodedText).trim().toUpperCase();
    const item = byBarcode.get(code) || null;
    setResult({ code, item });
    stopScan();
  };

  const startScan = async () => {
    setError(''); setResult(null);
    try {
      const html5 = new Html5Qrcode('fisc-reader');
      scannerRef.current = html5;
      setScanning(true);
      await html5.start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, onDecoded, () => {});
    } catch (e) {
      setError('No se pudo abrir la cámara: ' + (e?.message || e) + '. Da permiso de cámara y usa HTTPS.');
      setScanning(false);
    }
  };

  useEffect(() => () => { stopScan(); }, []);

  const printLabels = () => window.print();

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">🏛️ Fiscalización de Bienes del Estado</h1>
          <p className="page-sub">{stateAssets.length} bien(es) del estado registrados con código de barras. Escanea para verificar que un bien está registrado y evitar sustituciones.</p>
        </div>
        <button className="btn-ghost no-print" onClick={printLabels}>🖨️ Imprimir etiquetas QR</button>
      </div>

      {/* Escáner */}
      <div className="panel no-print">
        <h3 className="panel-title">📷 Escanear código</h3>
        {error && <div className="badge critico" style={{ display: 'block', marginBottom: 10, textTransform: 'none', padding: 10 }}>{error}</div>}
        <div id="fisc-reader" style={{ width: '100%', maxWidth: 380, margin: '0 auto', borderRadius: 12, overflow: 'hidden' }} />
        {!scanning
          ? <button className="btn-primary" style={{ marginTop: 12 }} onClick={startScan}>📷 Iniciar escáner</button>
          : <button className="btn-ghost" style={{ marginTop: 12 }} onClick={stopScan}>✕ Detener</button>}

        {result && (
          <div className={`verify-row ${result.item ? 'ok' : 'fail blink'}`} style={{ marginTop: 14 }}>
            {result.item ? (
              <>
                <span style={{ fontSize: '1.3rem' }}>✅</span>
                <span className="name">{result.item.name}</span>
                <span className="detail">
                  {result.code} · {result.item.stock} {result.item.unit} · {result.item.ente}
                  {result.item.notaEntrega ? ` · nota ${result.item.notaEntrega}` : ''}
                  {result.item.serialNumber ? ` · S/N: ${result.item.serialNumber}` : ''}
                </span>
                {canMoveInventory && (
                  <button className="btn-sm btn-confirm" onClick={() => {
                    const res = applyMovement({ itemId: result.item.id, type: 'Salida', qty: 1, concept: `Fiscalización: salida verificada por QR ${result.code}` });
                    if (res.ok) setResult(null);
                  }}>➖ Registrar salida (1)</button>
                )}
              </>
            ) : (
              <>
                <span style={{ fontSize: '1.3rem' }}>🚨</span>
                <span className="name">Código NO registrado: {result.code}</span>
                <span className="detail" style={{ color: 'var(--critical)' }}>Posible bien no autorizado o sustitución. Verifica con la coordinación.</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Registro + etiquetas QR imprimibles */}
      <div className="panel">
        <div className="page-head" style={{ marginBottom: 12 }}>
          <h3 className="panel-title" style={{ margin: 0 }}>🏷️ Registro de bienes del estado ({filteredAssets.length})</h3>
          <select className="no-print" value={enteFilter} onChange={(e) => setEnteFilter(e.target.value)} style={{ maxWidth: 220 }}>
            {entes.map((en) => <option key={en}>{en}</option>)}
          </select>
        </div>
        {filteredAssets.length === 0 ? (
          <p className="empty-state">No hay bienes del estado registrados. Marca “🏛️ Bien del Estado” al agregar un insumo en Inventario.</p>
        ) : (
          <div className="qr-grid">
            {filteredAssets.map((i) => (
              <div className="qr-label" key={i.id}>
                <QrImg text={i.barcode} />
                <div className="qr-code">{i.barcode}</div>
                <div className="qr-name">{i.name}</div>
                <div className="qr-meta">{i.stock} {i.unit} · {i.ente}{i.notaEntrega ? ` · ${i.notaEntrega}` : ''}</div>
                <div className="qr-serial" style={{ fontSize: '0.74rem', borderTop: '1px dashed var(--border-strong)', marginTop: 4, paddingTop: 4, color: 'var(--text-2)' }}>
                  S/N: {i.serialNumber || '_________________'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
