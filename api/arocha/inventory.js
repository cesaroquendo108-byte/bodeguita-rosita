import { pbAuth, loadDataset, saveDataset, checkApiKey, cors, norm, nextBarcode, logApi } from '../_lib/pb.js';

/**
 * API de Inventario de Arocha (para entes externos y el OpenClaw del refugio).
 *  GET  /api/arocha/inventory            -> lista el inventario
 *  POST /api/arocha/inventory {items:[]} -> agrega/suma ítems (entrada de almacén)
 *      item: { name, qty, category?, unit?, ente?, isStateAsset?, notaEntrega? }
 * Auth: header x-api-key: <AROCHA_API_KEY>  (o ?key=)
 */
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  logApi(req, res);
  if (!checkApiKey(req)) return res.status(401).json({ ok: false, error: 'API key inválida o ausente.' });

  let token;
  try {
    token = await pbAuth();
  } catch (e) {
    return res.status(502).json({ ok: false, error: `No se pudo autenticar con el servidor: ${e.message}` });
  }

  try {
    const { id, data } = await loadDataset(token, 'inventory', []);
    const inventory = Array.isArray(data) ? data : [];

    if (req.method === 'GET') {
      return res.status(200).json({ ok: true, count: inventory.length, inventory });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const items = Array.isArray(body.items) ? body.items : (body.name ? [body] : []);
      if (!items.length) return res.status(400).json({ ok: false, error: 'Envía { items: [{ name, qty }] }.' });

      const result = [];
      for (const raw of items) {
        const name = String(raw.name || '').trim();
        const qty = Math.max(0, Number(raw.qty ?? raw.stock) || 0);
        if (!name) continue;
        const existing = inventory.find((i) => norm(i.name) === norm(name));
        if (existing) {
          existing.stock = Number(existing.stock || 0) + qty;
          result.push({ action: 'sumado', name: existing.name, added: qty, stock: existing.stock, barcode: existing.barcode });
        } else {
          const nuevo = {
            id: `i${Date.now()}${Math.floor(Math.random() * 1000)}`,
            orgId: 'arocha-1',
            barcode: nextBarcode(inventory),
            name,
            category: raw.category || 'Otro',
            unit: raw.unit || 'unidades',
            stock: qty, goal: qty, unitCost: Number(raw.unitCost) || 0, gramsPerUnit: 0,
            ente: raw.ente || 'Otro', isStateAsset: !!raw.isStateAsset, notaEntrega: raw.notaEntrega || '',
            parish: 'Petare', source: raw.source || 'api',
          };
          inventory.unshift(nuevo);
          result.push({ action: 'creado', name: nuevo.name, added: qty, stock: nuevo.stock, barcode: nuevo.barcode });
        }
      }

      await saveDataset(token, 'inventory', id, inventory);
      return res.status(200).json({ ok: true, procesados: result.length, result, total_items: inventory.length });
    }

    return res.status(405).json({ ok: false, error: 'Método no permitido.' });
  } catch (e) {
    return res.status(502).json({ ok: false, error: `Error con el inventario: ${e.message}` });
  }
}
