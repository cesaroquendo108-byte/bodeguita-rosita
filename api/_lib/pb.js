/**
 * Helpers compartidos para las APIs de Arocha (leen/escriben los datasets
 * en PocketBase del VPS). Archivos bajo /api/_lib no se exponen como rutas.
 */
import axios from 'axios';
import { waitUntil } from '@vercel/functions';

const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';
const ORG = 'arocha-1';

// Autentica como el usuario de servicio y devuelve el token.
export async function pbAuth() {
  const identity = process.env.AROCHA_PB_USER;
  const password = process.env.AROCHA_PB_PASS;
  if (!identity || !password) throw new Error('Faltan AROCHA_PB_USER / AROCHA_PB_PASS');
  const r = await axios.post(`${PB_URL}/api/collections/users/auth-with-password`,
    { identity, password }, { timeout: 8000 });
  return r.data.token;
}

// Carga un dataset (people, inventory, ...) -> { id, data } o { id: null, data: fallback }
export async function loadDataset(token, name, fallback) {
  const filter = encodeURIComponent(`orgId = "${ORG}" && name = "${name}"`);
  const r = await axios.get(`${PB_URL}/api/collections/datasets/records?perPage=1&filter=${filter}`,
    { headers: { Authorization: token }, timeout: 8000 });
  const rec = r.data.items && r.data.items[0];
  return rec ? { id: rec.id, data: rec.data } : { id: null, data: fallback };
}

// Guarda un dataset (crea si no existe).
export async function saveDataset(token, name, id, data) {
  const headers = { Authorization: token };
  if (id) {
    await axios.patch(`${PB_URL}/api/collections/datasets/records/${id}`, { data }, { headers, timeout: 8000 });
  } else {
    await axios.post(`${PB_URL}/api/collections/datasets/records`, { orgId: ORG, name, data }, { headers, timeout: 8000 });
  }
}

// Verifica la API key (header x-api-key o ?key=). Devuelve true/false.
export function checkApiKey(req) {
  const expected = process.env.AROCHA_API_KEY;
  if (!expected) return false;
  const got = req.headers['x-api-key'] || (req.query && req.query.key) || '';
  return got === expected;
}

export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key');
}

// Registro best-effort de la request en el dataset api_log (para la analítica del
// backoffice). No bloquea ni rompe el handler; se dispara al terminar la respuesta.
async function appendApiLog(rec) {
  try {
    const token = await pbAuth();
    const { id, data } = await loadDataset(token, 'api_log', []);
    const arr = (Array.isArray(data) ? data : []).slice(-1999);
    arr.push(rec);
    await saveDataset(token, 'api_log', id, arr);
  } catch { /* best-effort: nunca afecta la respuesta */ }
}

export function logApi(req, res, meta = {}) {
  if (req.method === 'OPTIONS') return; // no registrar preflights
  const start = Date.now();
  const path = String(req.url || '').split('?')[0];
  const origEnd = res.end.bind(res);
  let logged = false;
  // Interceptar res.end para capturar el estado final y encolar el registro CON
  // waitUntil: en serverless la función se congela al responder, así que hay que
  // mantenerla viva hasta que el escrito a PocketBase termine.
  res.end = (...args) => {
    if (!logged) {
      logged = true;
      try {
        const ua = String(req.headers['user-agent'] || '');
        const rec = {
          ts: new Date().toISOString(),
          method: req.method,
          path,
          status: res.statusCode,
          ms: Date.now() - start,
          actor: meta.actor || (checkApiKey(req) ? 'api-key' : 'anon'),
          platform: /bot|curl|node|python|axios|okhttp/i.test(ua) ? 'automatizacion' : 'navegador',
          ua: ua.slice(0, 80),
        };
        const p = appendApiLog(rec);
        try { waitUntil(p); } catch { /* sin runtime fluido: best-effort */ }
      } catch { /* nunca afecta la respuesta */ }
    }
    return origEnd(...args);
  };
}

export const norm = (s) => String(s || '').toLowerCase()
  .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
  .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n')
  .replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

export function nextBarcode(inventory) {
  const nums = (inventory || [])
    .map((i) => /^ARO-(\d+)$/.exec(i.barcode || ''))
    .filter(Boolean).map((m) => Number(m[1]));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `ARO-${String(next).padStart(4, '0')}`;
}
