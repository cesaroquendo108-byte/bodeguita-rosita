function getTimeoutSignal(ms = 7000) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

function parsePositiveRate(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Obtiene la tasa oficial BCV desde `/api/rates` (Finve Data API) con
 * respaldo automatico en `ve.dolarapi.com/v1/dolares/oficial`.
 */
export async function fetchBcvRate() {
  let primaryError = null;

  try {
    const res = await fetch('/api/rates', { signal: getTimeoutSignal(7000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rate = parsePositiveRate(data?.rate);
    if (!rate) throw new Error('Respuesta sin tasa BCV válida');

    return {
      rate,
      previousRate: parsePositiveRate(data?.previousRate),
      date: data?.date || new Date().toISOString().slice(0, 10),
      source: data?.source || 'BCV via API Finve',
    };
  } catch (err) {
    primaryError = err;
  }

  try {
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
      signal: getTimeoutSignal(7000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rate = parsePositiveRate(data?.promedio ?? data?.venta ?? data?.rate);
    if (!rate) throw new Error('Respuesta DolarAPI sin tasa válida');

    return {
      rate,
      previousRate: null,
      date: data?.fechaActualizacion || new Date().toISOString().slice(0, 10),
      source: 'BCV via DolarAPI',
    };
  } catch (fallbackErr) {
    throw new Error(
      `No se pudo consultar la tasa BCV (/api/rates: ${primaryError?.message || primaryError}; DolarAPI: ${fallbackErr?.message || fallbackErr})`,
    );
  }
}

/**
 * Consulta la tasa paralela referencial (opcional). Devuelve `null` en silencio si falla.
 */
export async function fetchParaleloRef() {
  try {
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/paralelo', {
      signal: getTimeoutSignal(7000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rate = parsePositiveRate(data?.promedio ?? data?.venta ?? data?.rate);
    if (!rate) return null;

    return {
      rate,
      promedio: rate,
      date: data?.fechaActualizacion || null,
      source: 'Paralelo via DolarAPI',
    };
  } catch {
    return null;
  }
}

export function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100 * (1 + Number.EPSILON)) / 100 || 0;
}

export function formatUsd(n) {
  const num = round2(n);
  const abs = Math.abs(num).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-$${abs}` : `$${abs}`;
}

export function formatBs(n) {
  const num = round2(n);
  const abs = Math.abs(num).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-Bs. ${abs}` : `Bs. ${abs}`;
}

export function usdToBs(usd, rate) {
  const u = Number(usd);
  const r = Number(rate);
  if (!Number.isFinite(u) || !Number.isFinite(r) || r <= 0) return 0;
  return round2(u * r);
}

export function bsToUsd(bs, rate) {
  const b = Number(bs);
  const r = Number(rate);
  if (!Number.isFinite(b) || !Number.isFinite(r) || r <= 0) return 0;
  return round2(b / r);
}
