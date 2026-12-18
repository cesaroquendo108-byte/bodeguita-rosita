/**
 * Proxy serverless de tasas cambiarias (Vercel Function).
 * Llama a la Data API de Finve con el token guardado como variable de
 * entorno del servidor (FINVE_DATA_API_TOKEN) - el token NUNCA llega al
 * navegador. Consulta USD (BCV), EUR (BCV) y USDT (Paralelo) en paralelo
 * con respaldo automatico en DolarAPI para la tasa paralela.
 */

function getTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

function parsePositiveRate(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

async function fetchFinveCurrency(currency, token, timeoutMs = 8000) {
  const url = `https://api.finve.net/data/v1/rates?currency=${encodeURIComponent(currency)}&sort=desc`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: getTimeoutSignal(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Finve API ${currency} ${res.status}`);
  }
  const json = await res.json();
  const rows = Array.isArray(json?.data) ? json.data : [];
  const latest = rows[0];
  const previous = rows[1];
  const rate = parsePositiveRate(latest?.exchangeRate);
  if (!latest || !rate) {
    throw new Error(`Finve API ${currency} sin datos`);
  }
  return {
    rate,
    previousRate: parsePositiveRate(previous?.exchangeRate),
    date: latest.validAt || latest.operationDate || null,
  };
}

async function fetchDolarApiParalelo(timeoutMs = 6000) {
  try {
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/paralelo', {
      signal: getTimeoutSignal(timeoutMs),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rate = parsePositiveRate(data?.promedio ?? data?.venta ?? data?.rate);
    if (!rate) return null;
    return {
      rate,
      date: data?.fechaActualizacion || null,
      source: 'Paralelo via DolarAPI',
    };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  // CORS y headers de seguridad: el APK (capacitor://localhost) consume este
  // endpoint desde otro origen, ademas del navegador web.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Metodo no permitido' });
  }

  // Sanear BOM/zero-width/CRLF (PowerShell agrega U+FEFF al grabar la env var)
  const raw = process.env.FINVE_DATA_API_TOKEN || '';
  const token = raw.replace(/[\uFEFF\u200B\r\n]/g, '').trim();
  if (!token) {
    return res.status(503).json({ error: 'Tasa no configurada en el servidor' });
  }

  try {
    const [usdResult, eurResult, usdtResult] = await Promise.allSettled([
      fetchFinveCurrency('USD', token),
      fetchFinveCurrency('EUR', token),
      fetchFinveCurrency('USDT', token),
    ]);

    if (usdResult.status !== 'fulfilled' || !usdResult.value?.rate) {
      const reason = usdResult.status === 'rejected' ? usdResult.reason : new Error('USD sin datos');
      throw reason;
    }

    const usd = usdResult.value;
    const eurRate = eurResult.status === 'fulfilled' ? eurResult.value.rate : null;

    let paraleloRate = null;
    let paraleloDate = null;
    let parallelSource = null;

    if (usdtResult.status === 'fulfilled' && usdtResult.value?.rate) {
      paraleloRate = usdtResult.value.rate;
      paraleloDate = usdtResult.value.date;
      parallelSource = 'USDT via API Finve';
    } else {
      const fallbackPar = await fetchDolarApiParalelo(6000);
      if (fallbackPar?.rate) {
        paraleloRate = fallbackPar.rate;
        paraleloDate = fallbackPar.date;
        parallelSource = fallbackPar.source;
      }
    }

    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=86400');
    return res.status(200).json({
      currency: 'USD',
      rate: usd.rate,
      date: usd.date,
      previousRate: usd.previousRate,
      source: 'BCV via API Finve',
      eurRate,
      paraleloRate,
      paraleloDate,
      parallelSource,
    });
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e) });
  }
}
