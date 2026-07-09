import axios from 'axios';
import { cors, logApi } from '../_lib/pb.js';

/**
 * Estima el FACTOR DE CORRECCIÓN culinario (merma de habilitación) de un ingrediente
 * cuando no está en la tabla. GET /api/arocha/merma?ingredient=celery
 * Fallback inteligente con IA (Gemini vía OpenRouter) en vez de asumir 1.0.
 * Auth: token de PocketBase (Authorization) o x-api-key.
 */
const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';
const KEY = process.env.OPENROUTER_API_KEY;
const MODEL = process.env.OPENROUTER_TEXT_MODEL || 'google/gemini-3.1-flash-lite';
const cache = new Map();

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  logApi(req, res);
  const ingredient = String(req.query.ingredient || '').trim();
  if (!ingredient) return res.status(400).json({ ok: false, error: 'Falta ?ingredient' });

  const apiOk = req.headers['x-api-key'] && req.headers['x-api-key'] === process.env.AROCHA_API_KEY;
  const auth = req.headers.authorization || '';
  if (!apiOk) {
    if (!auth) return res.status(401).json({ ok: false, error: 'No autorizado.' });
    try { await axios.post(`${PB_URL}/api/collections/users/auth-refresh`, {}, { headers: { Authorization: auth }, timeout: 6000 }); }
    catch { return res.status(401).json({ ok: false, error: 'Sesión inválida.' }); }
  }
  if (!KEY) return res.status(503).json({ ok: false, error: 'OPENROUTER_API_KEY no configurada.' });

  const k = ingredient.toLowerCase();
  if (cache.has(k)) return res.status(200).json(cache.get(k));

  const prompt = `Eres chef experto en costos de cocina. Dame el FACTOR DE CORRECCIÓN culinario estándar (merma de habilitación/limpieza) del ingrediente "${ingredient}".
El factor = peso bruto a comprar / peso neto utilizable. Referencias: célery/apio ~2.0 (50% merma), cebolla ~1.1, zanahoria ~1.12, carne con hueso ~1.3, pescado entero ~1.6, papa ~1.15. Ingredientes secos/enlatados ~1.0.
Responde SOLO un JSON: {"factor": number, "mermaPct": number, "note": "razón breve"}.`;
  try {
    const r = await axios.post('https://openrouter.ai/api/v1/chat/completions',
      { model: MODEL, messages: [{ role: 'user', content: prompt }], temperature: 0, max_tokens: 200 },
      { headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Arocha Merma' }, timeout: 20000 });
    const txt = r.data?.choices?.[0]?.message?.content || '';
    const m = /\{[\s\S]*\}/.exec(txt);
    const j = m ? JSON.parse(m[0]) : null;
    const factor = j && Number(j.factor) > 0 ? Number(j.factor) : 1.15;
    const payload = { ok: true, ingredient, correctionFactor: +factor.toFixed(2), mermaPct: j?.mermaPct ?? Math.round((1 - 1 / factor) * 100), note: j?.note || 'estimado por IA', source: 'ia' };
    cache.set(k, payload);
    res.setHeader('Cache-Control', 's-maxage=604800');
    return res.status(200).json(payload);
  } catch (e) {
    return res.status(502).json({ ok: false, error: `IA: ${e.message}`, correctionFactor: 1.15 });
  }
}
export const config = { maxDuration: 30 };
