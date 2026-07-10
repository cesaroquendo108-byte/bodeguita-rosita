import axios from 'axios';
import { checkApiKey, cors, logApi } from '../_lib/pb.js';

/**
 * Mapeo inteligente de columnas de Excel al censo (IA via OpenRouter).
 * POST /api/arocha/import-map  { headers: ["Nombre","CI",...], rows: [[...], ...] }
 *   -> { ok, mapping: { "<encabezado>": "<campo|ignorar>" } }
 *
 * Auth: header x-api-key: <AROCHA_API_KEY>  ó  Authorization: <token PocketBase> (app).
 */
const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';

const FIELDS = [
  'name', 'surname', 'ci', 'age', 'birthdate', 'sex', 'phone', 'email',
  'condition', 'medication', 'familyGroup', 'parish', 'municipality', 'state',
  'marital_status', 'schooling', 'last_company_worked', 'rif', 'ignorar',
];

async function verifyPbToken(authToken) {
  try {
    const r = await axios.post(`${PB_URL}/api/collections/users/auth-refresh`, {},
      { headers: { Authorization: authToken }, timeout: 6000 });
    return r.data.token || authToken;
  } catch { return null; }
}

function extractJson(text) {
  if (!text) return null;
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const raw = fence ? fence[1] : text;
  const s = raw.indexOf('{'); const e = raw.lastIndexOf('}');
  if (s === -1 || e === -1) return null;
  try { return JSON.parse(raw.slice(s, e + 1)); } catch { return null; }
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  logApi(req, res);
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Solo POST.' });

  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return res.status(503).json({ ok: false, error: 'OPENROUTER_API_KEY no configurada.' });

  if (!checkApiKey(req)) {
    const auth = req.headers.authorization || '';
    const pbToken = auth ? await verifyPbToken(auth) : null;
    if (!pbToken) return res.status(401).json({ ok: false, error: 'No autorizado (x-api-key o token de sesión).' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const headers = Array.isArray(body.headers) ? body.headers.slice(0, 40) : [];
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 8) : [];
  if (!headers.length) return res.status(400).json({ ok: false, error: 'Envía { headers, rows }.' });

  const MODEL = process.env.OPENROUTER_CHAT_MODEL || 'deepseek/deepseek-chat';
  const prompt = `Eres el asistente de censo de un refugio de damnificados en Venezuela. Una institución envió un Excel rudimentario con personas. Mapea CADA encabezado de columna al campo del censo que corresponda.

Campos disponibles (usa EXACTAMENTE estos ids): ${FIELDS.join(', ')}.
- "name"=nombre (o nombre completo), "surname"=solo apellidos, "ci"=cédula/documento, "birthdate"=fecha de nacimiento, "age"=edad numérica, "familyGroup"=grupo/núcleo familiar, "condition"=patología/condición de salud, "last_company_worked"=ocupación u oficio, "state"=estado como UBICACIÓN (no civil), "marital_status"=estado civil.
- Si una columna no corresponde a nada (observaciones, números de fila, firmas), usa "ignorar".

Encabezados: ${JSON.stringify(headers)}
Filas de muestra: ${JSON.stringify(rows)}

Devuelve SOLO un JSON válido: {"mapping": {"<encabezado tal cual>": "<campo>"}} con TODOS los encabezados como claves.`;

  try {
    const r = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
      model: MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
    }, { headers: { Authorization: `Bearer ${key}` }, timeout: 45000 });

    const parsed = extractJson(r.data?.choices?.[0]?.message?.content || '');
    if (!parsed || typeof parsed.mapping !== 'object') {
      return res.status(502).json({ ok: false, error: 'La IA no devolvió un mapeo válido.' });
    }
    // Sanear: solo campos conocidos; encabezados no mapeados -> ignorar
    const mapping = {};
    for (const h of headers) {
      const f = String(parsed.mapping[h] || 'ignorar');
      mapping[h] = FIELDS.includes(f) ? f : 'ignorar';
    }
    return res.status(200).json({ ok: true, mapping, model: MODEL });
  } catch (e) {
    return res.status(502).json({ ok: false, error: `IA no disponible: ${e?.response?.status || e.message}` });
  }
}
