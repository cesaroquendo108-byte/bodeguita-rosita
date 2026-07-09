import axios from 'axios';
import { checkApiKey, cors, logApi } from '../_lib/pb.js';

const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';

async function verifyPbToken(authToken) {
  try {
    const r = await axios.post(`${PB_URL}/api/collections/users/auth-refresh`, {},
      { headers: { Authorization: authToken }, timeout: 6000 });
    return r.data.token || authToken;
  } catch { return null; }
}

/**
 * Servicio de envío de correos utilizando Resend.
 * POST /api/arocha/send-email
 * Headers:
 *   Content-Type: application/json
 *   x-api-key: <AROCHA_API_KEY> (o auth de la aplicación con Authorization: <token PocketBase>)
 * Body:
 *   {
 *     "to": "destinatario@correo.com",
 *     "subject": "Asunto del Correo",
 *     "html": "<p>Contenido HTML del correo</p>",
 *     "text": "Contenido en texto plano (opcional)"
 *   }
 */
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  logApi(req, res);

  // Auth: API key (bot) o token PB (app)
  let pbToken = null;
  const viaApiKey = checkApiKey(req);
  if (!viaApiKey) {
    const auth = req.headers.authorization || '';
    if (auth) pbToken = await verifyPbToken(auth);
    if (!pbToken) return res.status(401).json({ ok: false, error: 'No autorizado (x-api-key o token de sesión).' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido. Usa POST.' });
  }

  const { to, subject, html, text } = req.body || {};

  if (!to || !subject || (!html && !text)) {
    return res.status(400).json({ ok: false, error: 'Faltan parámetros requeridos: to, subject, y html o text.' });
  }

  const resendKey = process.env.RESEND_API_KEY;

  // Fallback si no está configurada la API Key (Modo Desarrollo/Simulación)
  if (!resendKey || resendKey === 'mock_key' || resendKey.trim() === '') {
    console.log('====================================');
    console.log('SIMULACIÓN DE ENVÍO DE CORREO (RESEND)');
    console.log(`Para: ${to}`);
    console.log(`Asunto: ${subject}`);
    console.log(`Contenido: ${html || text}`);
    console.log('====================================');

    return res.status(200).json({
      ok: true,
      simulated: true,
      message: 'Correo simulado correctamente (RESEND_API_KEY no configurada).',
      data: { to, subject }
    });
  }

  try {
    const response = await axios.post(
      'https://api.resend.com/emails',
      {
        from: 'Arocha Refugio <no-reply@refugioarocha.org>', // Reemplazar con dominio verificado si es necesario
        to,
        subject,
        html: html || text,
        text: text || '',
      },
      {
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    return res.status(200).json({
      ok: true,
      simulated: false,
      data: response.data
    });
  } catch (error) {
    const errorData = error.response?.data || error.message;
    console.error('Error al enviar correo por Resend:', errorData);
    return res.status(500).json({
      ok: false,
      error: 'Error al enviar correo por Resend.',
      details: errorData
    });
  }
}
