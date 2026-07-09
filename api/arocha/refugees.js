import { pbAuth, loadDataset, checkApiKey, cors, logApi } from '../_lib/pb.js';

/**
 * API de Refugiados de Arocha (datos del censo, para integraciones y correos).
 *  GET /api/arocha/refugees            -> lista completa del censo
 *  GET /api/arocha/refugees?email=1    -> solo los que tienen correo (para Resend)
 * Auth: header x-api-key: <AROCHA_API_KEY>
 *
 * OJO: devuelve datos personales. Usar solo con la API key, para fines
 * legítimos del refugio (notificaciones, coordinación con entes).
 */
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  logApi(req, res);
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Solo GET.' });
  if (!checkApiKey(req)) return res.status(401).json({ ok: false, error: 'API key inválida o ausente.' });

  let token;
  try {
    token = await pbAuth();
  } catch (e) {
    return res.status(502).json({ ok: false, error: `No se pudo autenticar con el servidor: ${e.message}` });
  }

  try {
    const { data } = await loadDataset(token, 'people', []);
    let people = Array.isArray(data) ? data : [];

    const onlyEmail = req.query.email === '1' || req.query.email === 'true';
    if (onlyEmail) {
      people = people.filter((p) => p.email && /.+@.+\..+/.test(p.email));
    }

    // Resumen demográfico útil para entes
    const active = people.filter((p) => p.presence !== 'Egresado');
    const summary = {
      total: active.length,
      con_correo: active.filter((p) => p.email && /.+@.+\..+/.test(p.email)).length,
      ninos_0_12: active.filter((p) => Number(p.age) <= 12).length,
      adultos_mayores: active.filter((p) => Number(p.age) >= 60).length,
      alertas_medicas: active.filter((p) => p.medication && !/^(ninguna|ninguno|no|—|-)?$/i.test(String(p.medication).trim())).length,
    };

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ ok: true, summary, count: people.length, refugees: people });
  } catch (e) {
    return res.status(502).json({ ok: false, error: `Error leyendo el censo: ${e.message}` });
  }
}
