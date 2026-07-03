import axios from 'axios';
import * as cheerio from 'cheerio';
import { HttpProxyAgent } from 'http-proxy-agent';
import { HttpsProxyAgent } from 'https-proxy-agent';

/**
 * Consulta de cédula al CNE (Venezuela) — port del proyecto PHP CedulaVE-API.
 * GET /api/cedula?nacionalidad=V&cedula=12345678
 * Devuelve el nombre + centro de votación desde el registro electoral público.
 *
 * OJO: el CNE bloquea IPs fuera de Venezuela. Configura PROXY_URL (un nodo VE)
 * en las variables de entorno de Vercel para que funcione desde producción.
 */

const CNE_BASE = process.env.CNE_BASE_URL
  || 'http://www.cne.gob.ve/web/registro_electoral/ce.php';

const FIELDS = [
  ['nombre', 'Nombre:'],
  ['estado', 'Estado:'],
  ['municipio', 'Municipio:'],
  ['parroquia', 'Parroquia:'],
  ['centro', 'Centro:'],
  ['direccion', 'Dirección:'],
];
const BOUNDARY_LABELS = [
  ...FIELDS.map(([, l]) => l),
  'Cédula:', 'SERVICIO ELECTORAL', 'Registro Electoral',
];

// Caché en instancias tibias (el dato del CNE es estable).
const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;

function buildProxyAgents(proxyUrl, targetUrl) {
  if (!proxyUrl) return {};
  const httpsAgent = new HttpsProxyAgent(proxyUrl);
  const httpAgent = targetUrl.startsWith('https:') ? httpsAgent : new HttpProxyAgent(proxyUrl);
  return { httpAgent, httpsAgent };
}

// Extrae cada campo desde su etiqueta hasta la etiqueta siguiente (robusto).
function parseCne(html) {
  const $ = cheerio.load(html);
  let text = $('body').text();
  if (!text.trim()) text = String(html).replace(/<[^>]+>/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();

  const upper = text.toUpperCase();
  const notFound =
    !upper.includes('NOMBRE:') ||
    upper.includes('ADVERTENCIA') ||
    upper.includes('NO SE ENCONTR') ||
    upper.includes('NO ESTÁ INSCRIT') ||
    upper.includes('NO REGISTRAD');
  if (notFound) return null;

  const out = {};
  for (const [key, label] of FIELDS) {
    const start = text.indexOf(label);
    if (start === -1) { out[key] = ''; continue; }
    const from = start + label.length;
    let end = text.length;
    for (const other of BOUNDARY_LABELS) {
      if (other === label) continue;
      const idx = text.indexOf(other, from);
      if (idx !== -1 && idx < end) end = idx;
    }
    out[key] = text.slice(from, end).replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return out.nombre ? out : null;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const nacionalidad = String(req.query.nacionalidad || req.query.nac || '').toUpperCase().trim();
  const cedulaRaw = String(req.query.cedula || req.query.dni || '').trim();

  // Validaciones (mismos códigos que el repo PHP original)
  if (nacionalidad !== 'V' && nacionalidad !== 'E') {
    return res.status(301).json({ status: 301, error: 'La nacionalidad debe ser "V" o "E".' });
  }
  if (!/^\d+$/.test(cedulaRaw)) {
    return res.status(302).json({ status: 302, error: 'La cédula solo puede contener números.' });
  }
  const cedula = cedulaRaw.replace(/^0+/, '');
  if (cedula.length < 3 || cedula.length > 8) {
    return res.status(303).json({ status: 303, error: 'Formato de cédula inválido (3 a 8 dígitos).' });
  }

  const key = `${nacionalidad}-${cedula}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    res.setHeader('X-Cache', 'HIT');
    return res.status(200).json(hit.data);
  }

  const url = `${CNE_BASE}?nacionalidad=${nacionalidad}&cedula=${cedula}`;
  const proxyUrl = process.env.PROXY_URL || '';

  let html;
  try {
    const resp = await axios.get(url, {
      timeout: Number(process.env.CNE_TIMEOUT_MS || 9000),
      responseType: 'text',
      maxRedirects: 5,
      proxy: false,
      ...buildProxyAgents(proxyUrl, url),
      validateStatus: (s) => s >= 200 && s < 600,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'es-VE,es;q=0.9',
      },
    });
    html = resp.data;
  } catch (err) {
    const geo = /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|timeout|socket hang up/i.test(err.message || '');
    return res.status(502).json({
      status: 502,
      error: geo && !proxyUrl
        ? 'No se pudo contactar al CNE (probable bloqueo geográfico). Configura PROXY_URL con un nodo en Venezuela.'
        : `Error consultando al CNE: ${err.message}`,
    });
  }

  const data = parseCne(html);
  if (!data) {
    return res.status(404).json({ status: 404, cedula: key, error: 'Cédula no registrada en el CNE.' });
  }

  const payload = {
    status: 200,
    cedula: key,
    nacionalidad,
    nombre: data.nombre,
    estado: data.estado,
    municipio: data.municipio,
    parroquia: data.parroquia,
    centro: data.centro,
    direccion: data.direccion,
  };
  cache.set(key, { at: Date.now(), data: payload });

  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).json(payload);
}

export const config = { maxDuration: 30 };
