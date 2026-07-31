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

function calculateAge(birthDateString) {
  if (!birthDateString || birthDateString === '0000-00-00') return null;
  const birthDate = new Date(birthDateString);
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

function calculateRifDigit(cedulaNum, documentType = 'V') {
  const docType = documentType.toUpperCase();
  const idStr = String(cedulaNum).replace(/\D/g, '');
  const length = idStr.length;
  if (length > 9 || length <= 3) return null;
  const calc = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const constantValues = [4, 3, 2, 7, 6, 5, 4, 3, 2];
  switch (docType) {
    case 'V': calc[0] = 1; break;
    case 'E': calc[0] = 2; break;
    case 'J': calc[0] = 3; break;
    case 'P': calc[0] = 4; break;
    case 'G': calc[0] = 5; break;
    default: return null;
  }
  const padded = idStr.padStart(8, '0');
  for (let i = 0; i < 8; i++) {
    calc[i + 1] = parseInt(padded[i], 10);
  }
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += calc[i] * constantValues[i];
  }
  const remainder = sum % 11;
  let digit = 11 - remainder;
  if (digit >= 10) digit = 0;
  return digit;
}

function formatRif(cedulaNum, documentType = 'V') {
  const digit = calculateRifDigit(cedulaNum, documentType);
  if (digit === null) return null;
  const idStr = String(cedulaNum).replace(/\D/g, '').padStart(8, '0');
  return `${documentType}${idStr}${digit}`;
}

function guessGender(name) {
  if (!name) return null;
  const first = name.trim().split(' ')[0].toUpperCase();
  
  const maleNames = [
    'ANDREA', 'ANGEL', 'ARIEL', 'JEAN', 'RENE', 'JESUS', 'JOSE', 'JUAN', 'CESAR', 'AUGUSTO', 
    'CARLOS', 'LUIS', 'MANUEL', 'PEDRO', 'MIGUEL', 'ALBERTO', 'JAVIER', 'FRANCISCO', 'JORGE', 
    'ENRIQUE', 'ANTONIO', 'RAMON', 'RAFAEL', 'DANIEL', 'DAVID', 'JONATHAN', 'EDWARD', 'ALEXANDER', 
    'VICTOR', 'EDGAR', 'HECTOR', 'WILMER', 'ORLANDO', 'FRANKLIN', 'EDWIN', 'RICHARD', 'GUSTAVO', 
    'JOSHUA', 'ELIA', 'ELIAS', 'LUCA', 'MATIA', 'TOBIA', 'GIOVANNY', 'YONNY', 'JHONNY', 'FREDDY', 
    'HENRY', 'HARRY', 'JIMMY', 'DANNY'
  ];
  
  const femaleNames = [
    'MARIA', 'KHARLA', 'ESPERANZA', 'YULLIANY', 'CARMEN', 'ISABEL', 'BEATRIZ', 'RAQUEL', 'IRENE', 
    'GENESIS', 'YOSBELY', 'YELITZA', 'NAYIBETH', 'MILAGROS', 'MERCEDES', 'INÉS', 'GLADYS', 'NURYS', 
    'LISBETH', 'YUDITH', 'ELIZABETH', 'YULITZA', 'MARIBEL', 'YELITZE', 'DEYSI', 'ANNY', 'NANCY', 
    'LIDIA', 'LIDY', 'SARA', 'RUTH', 'ESTHER'
  ];
  
  if (maleNames.includes(first)) return 'Masculino';
  if (femaleNames.includes(first)) return 'Femenino';
  
  if (/[AYH]$/i.test(first)) {
    return 'Femenino';
  }
  
  return null;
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

  // --- INTEGRACIÓN DE CEDULA.COM.VE API ---
  const appId = process.env.CEDULA_APP_ID || '9354';
  const token = process.env.CEDULA_TOKEN || '5a34b11edc91ba134780588f1e7ad3a2';

  if (appId && token) {
    try {
      const apiRes = await axios.get('https://api.cedula.com.ve/api/v1', {
        params: {
          app_id: appId,
          token: token,
          nacionalidad: nacionalidad,
          cedula: cedula,
        },
        timeout: Number(process.env.CEDULA_TIMEOUT_MS || 8000),
      });

      const resData = apiRes.data;
      if (resData && !resData.error && resData.data) {
        const d = resData.data;
        const nombre = d.nombre_completo
          || [d.primer_nombre, d.segundo_nombre, d.primer_apellido, d.segundo_apellido].filter(Boolean).join(' ')
          || '';

        if (nombre) {
          const cne = d.cne || {};
          const calculatedAge = calculateAge(d.fecha_nac);
          const guessedSex = guessGender(nombre);
          const payload = {
            status: 200,
            cedula: key,
            nacionalidad,
            nombre: nombre.toUpperCase().trim(),
            estado: (cne.estado || d.estado || '').toUpperCase().trim(),
            municipio: (cne.municipio || d.municipio || '').toUpperCase().trim(),
            parroquia: (cne.parroquia || d.parroquia || '').toUpperCase().trim(),
            centro: (cne.centro_electoral || cne.centro || d.centro || d.centro_votacion || '').toUpperCase().trim(),
            direccion: (d.direccion || '').toUpperCase().trim(),
            edad: calculatedAge,
            sexo: guessedSex,
            rif: d.rif ? d.rif.toUpperCase().trim() : formatRif(cedula, nacionalidad),
            last_company_worked: (d.last_company_worked || '').toUpperCase().trim(),
            marital_status: d.marital_status || null,
            phone: d.phone || null,
            email: d.email || null,
          };

          // Enriquecer con datos del Worker proxy si hay campos vacíos
          try {
            const workerUrl = `https://rapiconsulta-proxy.jimenezsmoises27.workers.dev/consult_dni?tipo=${nacionalidad}&numero=${cedula}`;
            const wRes = await axios.get(workerUrl, { timeout: 5000 });
            if (wRes.data && wRes.data.code === 200 && wRes.data.data) {
              const w = wRes.data.data;
              if (!payload.last_company_worked && w.last_company_worked) payload.last_company_worked = w.last_company_worked.toUpperCase().trim();
              if (!payload.phone && w.phone) payload.phone = w.phone;
              if (!payload.email && w.email) payload.email = w.email;
              if (!payload.marital_status && w.marital_status) payload.marital_status = w.marital_status;
            }
          } catch (_enrichErr) { /* no bloquear si falla el enriquecimiento */ }

          cache.set(key, { at: Date.now(), data: payload });
          res.setHeader('X-Source', 'CEDULA_API');
          return res.status(200).json(payload);
        }
      }
    } catch (err) {
      console.warn('Error al consultar Cedula.com.ve API, intentando fallback proxy:', err.message);
    }
  }

  // --- INTEGRACIÓN DE RAPICONSULTA CLOUDFLARE WORKER PROXY (FALLBACK RESILIENTE) ---
  try {
    const workerUrl = `https://rapiconsulta-proxy.jimenezsmoises27.workers.dev/consult_dni?tipo=${nacionalidad}&numero=${cedula}`;
    const workerRes = await axios.get(workerUrl, {
      timeout: Number(process.env.WORKER_TIMEOUT_MS || 8000),
    });
    const wData = workerRes.data;
    if (wData && wData.code === 200 && wData.data) {
      const d = wData.data;
      const nombre = [d.first_name, d.middle_name, d.last_name, d.second_last_name]
        .filter(Boolean)
        .join(' ')
        .toUpperCase()
        .trim();

      if (nombre) {
        const calculatedAge = calculateAge(d.birthdate);
        const guessedSex = d.sex ? (d.sex === 'M' ? 'Masculino' : d.sex === 'F' ? 'Femenino' : null) : guessGender(nombre);
        const payload = {
          status: 200,
          cedula: key,
          nacionalidad,
          nombre,
          estado: (d.address_state || '').toUpperCase().trim(),
          municipio: (d.address_municipality || '').toUpperCase().trim(),
          parroquia: (d.address_parish || '').toUpperCase().trim(),
          centro: '',
          direccion: (d.address || '').toUpperCase().trim(),
          edad: calculatedAge,
          sexo: guessedSex,
          rif: d.rif ? d.rif.toUpperCase().trim() : formatRif(cedula, nacionalidad),
          last_company_worked: (d.last_company_worked || '').toUpperCase().trim(),
          marital_status: d.marital_status || null,
          phone: d.phone || null,
          email: d.email || null,
        };
        cache.set(key, { at: Date.now(), data: payload });
        res.setHeader('X-Source', 'RAPICONSULTA_PROXY');
        return res.status(200).json(payload);
      }
    }
  } catch (err) {
    console.warn('Error al consultar RapiConsulta Worker Proxy, intentando consulta directa CNE:', err.message);
  }

  // --- CNE DIRECT SCRAPING (TERTIARY FALLBACK) ---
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

  const guessedSex = guessGender(data.nombre);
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
    edad: null,
    sexo: guessedSex,
    rif: formatRif(cedula, nacionalidad),
    last_company_worked: '',
    marital_status: null,
    phone: null,
    email: null,
  };
  cache.set(key, { at: Date.now(), data: payload });

  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).json(payload);
}

export const config = { maxDuration: 30 };
