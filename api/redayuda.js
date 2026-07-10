import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';

export default async function handler(req, res) {
  // CORS para que el APK (capacitor://localhost) pueda consultar la red humanitaria
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const { query, cedula } = req.query;

  const apiKey = process.env.REDAYUDA_API_KEY || process.env.HOSPITALES_API_KEY;
  const apiUrl = process.env.REDAYUDA_API_URL || 'https://ozuxfepfkvnxkywdsqxy.supabase.co/functions/v1/export-pacientes';
  const proxyUrl = process.env.PROXY_URL;

  // 1. Validar parámetros
  if (!query && !cedula) {
    return res.status(400).json({ error: 'Debe proporcionar un parámetro de búsqueda ("query" o "cedula").' });
  }

  // 2. Modo DEMO si no hay API Key configurada
  if (!apiKey) {
    const mockDb = [
      {
        id: 'ra-1',
        record_type: 'paciente_hospitalizado',
        title: 'José Antonio Pérez García',
        person_name: 'José Antonio Pérez García',
        cedula: '12345678',
        hospital: 'Hospital Universitario de Caracas',
        city: 'Caracas',
        detail: '40 años · Ingresado tras sismo',
        contacto: '0414-1234567',
        status: 'Localizado con vida',
        source_name: 'hospitalesenvenezuela.com'
      },
      {
        id: 'ra-2',
        record_type: 'persona_desaparecida',
        title: 'María Rodriguez',
        person_name: 'María Rodriguez',
        cedula: '87654321',
        hospital: null,
        city: 'Petare',
        detail: 'Buscada por familiares',
        contacto: '0412-9876543',
        status: 'Sin localizar',
        source_name: 'RedAyuda Nacional'
      }
    ];

    const results = mockDb.filter(r => {
      if (cedula && r.cedula === cedula) return true;
      if (query && r.person_name.toLowerCase().includes(query.toLowerCase())) return true;
      return false;
    });

    return res.status(200).json({
      ok: true,
      demo: true,
      results
    });
  }

  // 3. Consulta real usando la API Key y soporte de proxy
  try {
    let options = {
      headers: {
        'x-api-key': apiKey
      },
      timeout: 8000
    };

    if (proxyUrl) {
      options.httpsAgent = new HttpsProxyAgent(proxyUrl);
    }

    const response = await axios.get(apiUrl, options);
    const data = response.data;

    let results = [];
    if (data && Array.isArray(data.pacientes)) {
      results = data.pacientes.map((p, idx) => ({
        id: `hosp-${idx}`,
        record_type: 'paciente_hospitalizado',
        title: p.nombre,
        person_name: p.nombre,
        cedula: p.cedula,
        hospital: p.hospital,
        city: p.ciudad,
        detail: p.detalle || 'Ingresado',
        contacto: p.contacto,
        status: 'Localizado con vida',
        source_name: data.fuente || 'hospitalesenvenezuela.com'
      }));

      if (cedula) {
        results = results.filter(r => String(r.cedula).trim() === String(cedula).trim());
      } else if (query) {
        results = results.filter(r => r.person_name.toLowerCase().includes(query.toLowerCase()));
      }
    }

    return res.status(200).json({
      ok: true,
      demo: false,
      results
    });
  } catch (error) {
    console.error('Error al consultar RedAyuda/Hospitals API:', error.message);
    return res.status(502).json({
      error: `Error al consultar la red humanitaria (RedAyuda): ${error.message}. Verifica tu PROXY_URL o credenciales.`
    });
  }
}
