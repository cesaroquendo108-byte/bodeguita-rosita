/**
 * Proxy serverless de tasas cambiarias (Vercel Function).
 * Llama a la Data API de Finve con el token guardado como variable de
 * entorno del servidor (FINVE_DATA_API_TOKEN) — el token NUNCA llega al
 * navegador. Devuelve solo la tasa vigente y la anterior.
 */
export default async function handler(req, res) {
  // CORS: el APK (origen capacitor://localhost) consume este endpoint desde
  // otro origen. Sin estos headers el navegador del WebView bloquea la tasa
  // y la app cae al valor de respaldo (BCV viejo). Web same-origin no lo nota.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();

  // Sanear BOM/zero-width/CRLF (PowerShell agrega U+FEFF al grabar la env var)
  const raw = process.env.FINVE_DATA_API_TOKEN || '';
  const token = raw.replace(/[﻿​\r\n]/g, '').trim();
  if (!token) {
    return res.status(503).json({ error: 'Tasa no configurada en el servidor' });
  }
  try {
    const r = await fetch('https://api.finve.net/data/v1/rates?currency=USD&sort=desc', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error(`Finve API ${r.status}`);
    const json = await r.json();
    const rows = json.data || [];
    const latest = rows[0];
    const previous = rows[1];
    if (!latest) throw new Error('sin datos');
    // Cache en el edge por 30 min (la tasa BCV cambia 1 vez al dia habil)
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400');
    return res.status(200).json({
      currency: 'USD',
      rate: latest.exchangeRate,
      date: latest.validAt || latest.operationDate,
      previousRate: previous ? previous.exchangeRate : null,
      source: 'BCV via API Finve',
    });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
