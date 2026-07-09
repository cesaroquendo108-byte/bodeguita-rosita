import axios from 'axios';
import { pbAuth, loadDataset, saveDataset, checkApiKey, cors, norm, nextBarcode, logApi } from '../_lib/pb.js';

/**
 * Escaneo de facturas / notas de entrega con IA (Gemini via OpenRouter).
 * POST /api/arocha/scan-invoice  { image: "<dataURL|base64|url>", commit?: bool, ente?: string }
 *   -> extrae los renglones y (si commit) los suma al inventario.
 *
 * Auth: header x-api-key: <AROCHA_API_KEY>  (bot)  ó  Authorization: <token PocketBase> (app).
 */
const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';
const MODEL = process.env.OPENROUTER_VISION_MODEL || 'google/gemini-3.1-flash-lite';
const CATS = ['Alimentos', 'Proteínas y Lácteos', 'Hortalizas y Verduras', 'Víveres Secos', 'Salsas', 'Bebidas', 'Agua', 'Comida preparada', 'Medicinas', 'Insumos médicos', 'Higiene', 'Limpieza', 'Químicos y Detergentes', 'Contenedores y Desechos', 'Lencería', 'Ropa', 'Colchonetas', 'Electrodomésticos', 'Mobiliario', 'Oficina', 'Iluminación', 'Bebés', 'Energía/Gas', 'Juguetes'];

async function verifyPbToken(authToken) {
  try {
    const r = await axios.post(`${PB_URL}/api/collections/users/auth-refresh`, {},
      { headers: { Authorization: authToken }, timeout: 6000 });
    return r.data.token || authToken;
  } catch { return null; }
}

function toDataUrl(image) {
  if (!image) return null;
  if (image.startsWith('http')) return image;                 // URL directa
  if (image.startsWith('data:')) return image;                // ya es dataURL
  return `data:image/jpeg;base64,${image}`;                   // base64 pelado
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

  // Auth: API key (bot) o token PB (app)
  let pbToken = null;
  const viaApiKey = checkApiKey(req);
  if (!viaApiKey) {
    const auth = req.headers.authorization || '';
    if (auth) pbToken = await verifyPbToken(auth);
    if (!pbToken) return res.status(401).json({ ok: false, error: 'No autorizado (x-api-key o token de sesión).' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const imageUrl = body.image ? toDataUrl(body.image) : null;
  const audioB64 = body.audio || null; // base64 puro
  const audioFmt = body.audioFormat || 'ogg';
  const textInput = body.text || null;

  if (!imageUrl && !audioB64 && !textInput) {
    return res.status(400).json({ ok: false, error: 'Envía { image }, { audio } o { text }.' });
  }

  const CHAT_MODEL = process.env.OPENROUTER_CHAT_MODEL || 'deepseek/deepseek-chat';
  const modelToUse = (textInput && !imageUrl && !audioB64) ? CHAT_MODEL : MODEL;

  const prompt = `Eres el asistente de inventario de un refugio de damnificados en Venezuela. Analiza ${textInput ? 'este TEXTO descriptivo' : (audioB64 ? 'esta NOTA DE VOZ (transcríbela) donde dictan' : 'esta FACTURA o NOTA DE ENTREGA con')} los bienes/insumos recibidos y extrae los renglones.
Devuelve SOLO un JSON válido con esta forma exacta:
{"items":[{"name":"...","qty":0,"unit":"unidades","category":"..."}],"ente":"...","nota":"..."}
Reglas: name = nombre corto en español (sin códigos). qty = cantidad numérica (si no hay, 1). unit = unidades/kg/litros/paquetes/cajas/bultos/rollos según aplique. category debe ser una de: ${CATS.join(', ')}. "ente" = quién entrega (si aparece). "nota" = número de nota de entrega si aparece. No inventes renglones.`;

  let content;
  if (textInput && !imageUrl && !audioB64) {
    content = `${prompt}\n\nTexto a analizar:\n${textInput}`;
  } else {
    content = [{ type: 'text', text: prompt }];
    if (imageUrl) content.push({ type: 'image_url', image_url: { url: imageUrl } });
    if (audioB64) content.push({ type: 'input_audio', input_audio: { data: audioB64, format: audioFmt } });
  }

  let aiText;
  try {
    const r = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
      model: modelToUse,
      messages: [{ role: 'user', content }],
      temperature: 0,
      max_tokens: 1500,
    }, {
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Arocha Invoice Scan' },
      timeout: 45000,
    });
    aiText = r.data?.choices?.[0]?.message?.content || '';
  } catch (e) {
    return res.status(502).json({ ok: false, error: `Error de la IA: ${e.response?.data?.error?.message || e.message}` });
  }

  const parsed = extractJson(aiText);
  if (!parsed || !Array.isArray(parsed.items)) {
    return res.status(422).json({ ok: false, error: 'La IA no devolvió renglones legibles.', raw: aiText.slice(0, 500) });
  }
  const items = parsed.items
    .map((it) => ({
      name: String(it.name || '').trim(),
      qty: Math.max(0, Number(it.qty) || 1),
      unit: it.unit || 'unidades',
      category: CATS.includes(it.category) ? it.category : 'Otro',
    }))
    .filter((it) => it.name);

  if (!body.commit) {
    return res.status(200).json({ ok: true, committed: false, ente: parsed.ente || body.ente || '', nota: parsed.nota || '', items });
  }

  // Commit -> sumar al inventario (token PB del usuario o de servicio)
  try {
    const token = pbToken || await pbAuth();
    const { id, data } = await loadDataset(token, 'inventory', []);
    const inventory = Array.isArray(data) ? data : [];
    const result = [];
    for (const it of items) {
      const existing = inventory.find((i) => norm(i.name) === norm(it.name));
      if (existing) {
        existing.stock = Number(existing.stock || 0) + it.qty;
        result.push({ action: 'sumado', name: existing.name, added: it.qty, stock: existing.stock, barcode: existing.barcode });
      } else {
        const nuevo = {
          id: `i${Date.now()}${Math.floor(Math.random() * 1000)}`, orgId: 'arocha-1',
          barcode: nextBarcode(inventory), name: it.name, category: it.category, unit: it.unit,
          stock: it.qty, goal: it.qty, unitCost: 0, gramsPerUnit: 0,
          ente: parsed.ente || body.ente || 'Otro', isStateAsset: !!body.isStateAsset,
          notaEntrega: parsed.nota || '', parish: 'Petare', source: 'factura-ia',
        };
        inventory.unshift(nuevo);
        result.push({ action: 'creado', name: nuevo.name, added: it.qty, stock: nuevo.stock, barcode: nuevo.barcode });
      }
    }
    await saveDataset(token, 'inventory', id, inventory);
    return res.status(200).json({ ok: true, committed: true, ente: parsed.ente || '', nota: parsed.nota || '', procesados: result.length, result });
  } catch (e) {
    return res.status(502).json({ ok: false, error: `Escaneo OK pero falló guardar: ${e.message}`, items });
  }
}

export const config = { maxDuration: 60 };
