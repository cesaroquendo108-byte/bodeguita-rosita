const PROD_API_ORIGIN = 'https://bodeguita-rosita.vercel.app';
const RATES_CACHE_KEY = 'rosita_last_rates_v1';

function resolveApiBase() {
  if (typeof window === 'undefined') return '';
  const proto = String(window.location?.protocol || '').toLowerCase();
  if (proto === 'capacitor:' || proto === 'file:') {
    return PROD_API_ORIGIN;
  }
  return '';
}

export const API_BASE = resolveApiBase();

const CARACAS_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Caracas',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const CARACAS_DATETIME_FORMATTER = new Intl.DateTimeFormat('es-VE', {
  timeZone: 'America/Caracas',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

/**
 * Devuelve la fecha actual en hora de Caracas (VET, UTC-4) en formato YYYY-MM-DD.
 * Evita el desfase UTC despues de las 8:00 PM hora de Venezuela.
 */
export function currentCaracasDate(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const target = Number.isNaN(d.getTime()) ? new Date() : d;
  return CARACAS_DATE_FORMATTER.format(target);
}

/**
 * Formatea una fecha o ISO string en formato legible es-VE en hora de Caracas.
 */
export function formatCaracasDateTime(isoOrDate) {
  if (!isoOrDate) return '';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return CARACAS_DATETIME_FORMATTER.format(d);
}

/**
 * Convierte cadenas numericas venezolanas o estandar ("1.234,56", "12,50", "12.50") a numero.
 */
export function parseVeNumber(val, fallback = 0) {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  if (val == null || typeof val === 'boolean') return fallback;

  let s = String(val)
    .trim()
    .replace(/(?:bs\.?|ves|usd|\$)/gi, '')
    .replace(/\s+/g, '')
    .replace(/[^\d.,+-]/g, '');

  if (!s || s === '-' || s === '+') return fallback;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const commaCount = (s.match(/,/g) || []).length;
    s = commaCount > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (lastDot !== -1) {
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount > 1) {
      s = s.replace(/\./g, '');
    }
  }

  const num = Number(s);
  return Number.isFinite(num) ? num : fallback;
}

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

function readCachedRates() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(RATES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function mergeAndSaveCache(patch) {
  try {
    if (typeof localStorage === 'undefined' || !patch || typeof patch !== 'object') return;
    const prev = readCachedRates() || {};
    const next = { ...prev };
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined && v !== null) {
        next[k] = v;
      }
    }
    next.cachedAt = new Date().toISOString();
    localStorage.setItem(RATES_CACHE_KEY, JSON.stringify(next));
  } catch {
    /* localStorage no disponible o lleno */
  }
}

function formatCacheSource(source, fallbackLabel) {
  if (!source) return fallbackLabel;
  const clean = String(source).replace(/\s*\(cache\)$/i, '').trim();
  return `${clean} (cache)`;
}

async function fetchApiRatesPayload(timeoutMs = 7000) {
  const res = await fetch(`${API_BASE}/api/rates`, {
    signal: getTimeoutSignal(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchDolarApiEndpoint(pathSegment, timeoutMs = 7000) {
  const res = await fetch(`https://ve.dolarapi.com/v1/dolares/${pathSegment}`, {
    signal: getTimeoutSignal(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Consulta todas las tasas unificadas (USD BCV, EUR BCV, USDT Paralelo) desde
 * `${API_BASE}/api/rates`, guarda cache local y cae a DolarAPI o cache local si falla.
 */
export async function fetchUnifiedRates() {
  let primaryError = null;

  try {
    const data = await fetchApiRatesPayload(7000);
    const rate = parsePositiveRate(data?.rate);
    if (!rate) throw new Error('Respuesta sin tasa BCV valida');

    const unified = {
      currency: 'USD',
      rate,
      previousRate: parsePositiveRate(data?.previousRate),
      date: data?.date || currentCaracasDate(),
      source: data?.source || 'BCV via API Finve',
      eurRate: parsePositiveRate(data?.eurRate),
      paraleloRate: parsePositiveRate(data?.paraleloRate),
      paraleloDate: data?.paraleloDate || null,
      parallelSource:
        data?.parallelSource ||
        (parsePositiveRate(data?.paraleloRate) ? 'USDT via API Finve' : null),
    };
    mergeAndSaveCache(unified);
    return unified;
  } catch (err) {
    primaryError = err;
  }

  try {
    const [ofRes, parRes] = await Promise.allSettled([
      fetchDolarApiEndpoint('oficial', 7000),
      fetchDolarApiEndpoint('paralelo', 7000),
    ]);

    if (ofRes.status !== 'fulfilled') {
      throw ofRes.reason || new Error('DolarAPI oficial fallo');
    }

    const ofData = ofRes.value;
    const rate = parsePositiveRate(ofData?.promedio ?? ofData?.venta ?? ofData?.rate);
    if (!rate) throw new Error('Respuesta DolarAPI sin tasa valida');

    const parData = parRes.status === 'fulfilled' ? parRes.value : null;
    const parRate = parData
      ? parsePositiveRate(parData?.promedio ?? parData?.venta ?? parData?.rate)
      : null;

    const cached = readCachedRates();
    const unified = {
      currency: 'USD',
      rate,
      previousRate: null,
      date: ofData?.fechaActualizacion || currentCaracasDate(),
      source: 'BCV via DolarAPI',
      eurRate: parsePositiveRate(cached?.eurRate),
      paraleloRate: parRate ?? parsePositiveRate(cached?.paraleloRate),
      paraleloDate: parRate
        ? parData?.fechaActualizacion || null
        : cached?.paraleloDate || null,
      parallelSource: parRate
        ? 'Paralelo via DolarAPI'
        : cached?.parallelSource
          ? formatCacheSource(cached.parallelSource, 'Paralelo cache local')
          : null,
    };
    mergeAndSaveCache(unified);
    return unified;
  } catch (fallbackErr) {
    const cached = readCachedRates();
    const cachedRate = parsePositiveRate(cached?.rate);
    if (cachedRate) {
      return {
        currency: 'USD',
        rate: cachedRate,
        previousRate: parsePositiveRate(cached?.previousRate),
        date: cached?.date || currentCaracasDate(),
        source: formatCacheSource(cached?.source, 'BCV cache local'),
        eurRate: parsePositiveRate(cached?.eurRate),
        paraleloRate: parsePositiveRate(cached?.paraleloRate),
        paraleloDate: cached?.paraleloDate || null,
        parallelSource: cached?.parallelSource
          ? formatCacheSource(cached.parallelSource, 'Paralelo cache local')
          : null,
        fromCache: true,
      };
    }

    throw new Error(
      `No se pudieron consultar las tasas (${API_BASE}/api/rates: ${primaryError?.message || primaryError}; DolarAPI: ${fallbackErr?.message || fallbackErr})`,
    );
  }
}

/**
 * Obtiene la tasa oficial BCV desde `${API_BASE}/api/rates` (Finve Data API) con
 * respaldo automatico en `ve.dolarapi.com/v1/dolares/oficial` y cache local offline.
 */
export async function fetchBcvRate() {
  let primaryError = null;

  try {
    const data = await fetchApiRatesPayload(7000);
    const rate = parsePositiveRate(data?.rate);
    if (!rate) throw new Error('Respuesta sin tasa BCV valida');

    const result = {
      rate,
      previousRate: parsePositiveRate(data?.previousRate),
      date: data?.date || currentCaracasDate(),
      source: data?.source || 'BCV via API Finve',
    };

    mergeAndSaveCache({
      ...result,
      eurRate: parsePositiveRate(data?.eurRate),
      paraleloRate: parsePositiveRate(data?.paraleloRate),
      paraleloDate: data?.paraleloDate || null,
      parallelSource: data?.parallelSource || null,
    });
    return result;
  } catch (err) {
    primaryError = err;
  }

  try {
    const data = await fetchDolarApiEndpoint('oficial', 7000);
    const rate = parsePositiveRate(data?.promedio ?? data?.venta ?? data?.rate);
    if (!rate) throw new Error('Respuesta DolarAPI sin tasa valida');

    const result = {
      rate,
      previousRate: null,
      date: data?.fechaActualizacion || currentCaracasDate(),
      source: 'BCV via DolarAPI',
    };
    mergeAndSaveCache(result);
    return result;
  } catch (fallbackErr) {
    const cached = readCachedRates();
    const cachedRate = parsePositiveRate(cached?.rate);
    if (cachedRate) {
      return {
        rate: cachedRate,
        previousRate: parsePositiveRate(cached?.previousRate),
        date: cached?.date || currentCaracasDate(),
        source: formatCacheSource(cached?.source, 'BCV cache local'),
        fromCache: true,
      };
    }

    throw new Error(
      `No se pudo consultar la tasa BCV (${API_BASE}/api/rates: ${primaryError?.message || primaryError}; DolarAPI: ${fallbackErr?.message || fallbackErr})`,
    );
  }
}

/**
 * Consulta la tasa paralela referencial. Aprovecha `${API_BASE}/api/rates` primero
 * con respaldo silencioso en DolarAPI y cache local. Devuelve `null` si falla todo.
 */
export async function fetchParaleloRef() {
  try {
    const data = await fetchApiRatesPayload(7000);
    const rate = parsePositiveRate(data?.paraleloRate);
    if (rate) {
      const result = {
        rate,
        promedio: rate,
        date: data?.paraleloDate || data?.date || null,
        source: data?.parallelSource || 'USDT via API Finve',
      };
      mergeAndSaveCache({
        paraleloRate: rate,
        paraleloDate: result.date,
        parallelSource: result.source,
      });
      return result;
    }
  } catch {
    /* fallback silencioso a DolarAPI */
  }

  try {
    const data = await fetchDolarApiEndpoint('paralelo', 7000);
    const rate = parsePositiveRate(data?.promedio ?? data?.venta ?? data?.rate);
    if (rate) {
      const result = {
        rate,
        promedio: rate,
        date: data?.fechaActualizacion || null,
        source: 'Paralelo via DolarAPI',
      };
      mergeAndSaveCache({
        paraleloRate: rate,
        paraleloDate: result.date,
        parallelSource: result.source,
      });
      return result;
    }
  } catch {
    /* fallback silencioso a cache local */
  }

  const cached = readCachedRates();
  const cachedPar = parsePositiveRate(cached?.paraleloRate);
  if (cachedPar) {
    return {
      rate: cachedPar,
      promedio: cachedPar,
      date: cached?.paraleloDate || null,
      source: formatCacheSource(cached?.parallelSource, 'Paralelo cache local'),
      fromCache: true,
    };
  }

  return null;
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
