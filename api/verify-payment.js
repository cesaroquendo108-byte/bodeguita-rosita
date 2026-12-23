/**
 * Endpoint serverless para verificacion OCR de comprobantes de Pago Movil.
 * Valida sesion contra PocketBase y consulta modelo vision via OpenRouter.
 * Opera bajo diseno fail-open ante caidas de red/modelo para no bloquear caja.
 */

const DEFAULT_PB_URL = 'https://pb.157.173.104.214.nip.io';
const DEFAULT_VISION_MODEL = 'google/gemini-2.5-flash-lite';
const FALLBACK_VISION_MODELS = [
  'google/gemini-2.5-flash-lite',
  'google/gemini-3.5-flash-lite',
  'openai/gpt-4o-mini',
];
const MAX_IMAGE_DATA_URL_LENGTH = 3_200_000;
const MAX_RAW_BODY_BYTES = 3_600_000;
const DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

function getTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

function cleanEnvValue(value) {
  return String(value || '').replace(/[\uFEFF\u200B\r\n]/g, '').trim();
}

function parseNumberFlexible(val) {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (val == null || typeof val === 'boolean') return null;

  let s = String(val)
    .trim()
    .replace(/(?:bs\.?|ves|usd|\$)/gi, '')
    .replace(/\s+/g, '')
    .replace(/[^\d.,+-]/g, '');

  if (!s || s === '-' || s === '+') return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const commaCount = (s.match(/,/g) || []).length;
    s = commaCount > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (lastDot !== -1) {
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount > 1) {
      s = s.replace(/\./g, '');
    }
  }

  const num = Number(s);
  return Number.isFinite(num) ? num : null;
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    if (req.body.length > MAX_RAW_BODY_BYTES) {
      const err = new Error('Cuerpo demasiado grande');
      err.statusCode = 413;
      throw err;
    }
    return JSON.parse(req.body);
  }

  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_RAW_BODY_BYTES) {
      const err = new Error('Cuerpo demasiado grande');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function stripJsonFences(text) {
  const trimmed = String(text || '').trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function normalizeNullText(val) {
  if (val == null) return null;
  const s = String(val).trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') {
    return null;
  }
  return s;
}

function classifyServerResult({ extracted, expectedBs }) {
  const isReceipt = Boolean(extracted?.isReceipt);
  const bank = normalizeNullText(extracted?.bank);
  const referenceNumber = normalizeNullText(extracted?.referenceNumber);
  const rawAmount = parseNumberFlexible(extracted?.amountBs);
  const amountBs = rawAmount != null && rawAmount > 0 ? Math.round(rawAmount * 100) / 100 : null;
  const date = normalizeNullText(extracted?.date);
  const receiptStatus = normalizeNullText(extracted?.status);

  const rawConfidence = Number(extracted?.confidence);
  const confidence = Number.isFinite(rawConfidence)
    ? Math.max(0, Math.min(1, rawConfidence))
    : null;

  const suspicionReasons = Array.isArray(extracted?.suspicionReasons)
    ? extracted.suspicionReasons.map((item) => String(item || '').trim()).filter(Boolean)
    : [];

  if (receiptStatus && /rechaz|fallid|anulad|pendient|error|cancel/i.test(receiptStatus)) {
    const msg = `Estado en comprobante: ${receiptStatus}`;
    if (!suspicionReasons.includes(msg)) {
      suspicionReasons.push(msg);
    }
  }

  let status = 'verified';

  if (!isReceipt) {
    if (suspicionReasons.length === 0) {
      suspicionReasons.push('La imagen no parece un comprobante de pago valido');
    }
    status = 'manual_review';
  } else if (receiptStatus && /rechaz|fallid|anulad|pendient|error|cancel/i.test(receiptStatus)) {
    status = 'manual_review';
  } else if (amountBs == null) {
    if (suspicionReasons.length === 0) {
      suspicionReasons.push('No se pudo leer el monto en bolivares');
    }
    status = 'manual_review';
  } else if (expectedBs != null && expectedBs > 0 && Math.abs(amountBs - expectedBs) > 1) {
    status = 'amount_mismatch';
  } else if (!referenceNumber || referenceNumber.length < 4) {
    if (suspicionReasons.length === 0) {
      suspicionReasons.push('Numero de referencia ilegible o incompleto');
    }
    status = 'manual_review';
  } else if (suspicionReasons.length > 0 || (confidence !== null && confidence < 0.55)) {
    status = 'manual_review';
  } else if (expectedBs == null || expectedBs <= 0) {
    status = 'manual_review';
  }

  return {
    ok: true,
    status,
    referenceNumber,
    amountBs,
    bank,
    date,
    isReceipt,
    suspicionReasons,
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Metodo no permitido' });
  }

  // 1. Verificar autenticacion PocketBase
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '').trim();
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const pbToken = bearerMatch ? bearerMatch[1].trim() : '';

  if (!pbToken) {
    return res.status(401).json({ ok: false, error: 'Autenticacion requerida' });
  }

  const pbBase = cleanEnvValue(
    process.env.PB_URL || process.env.VITE_POCKETBASE_URL || DEFAULT_PB_URL,
  ).replace(/\/+$/, '');

  try {
    const authRes = await fetch(`${pbBase}/api/collections/users/auth-refresh`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${pbToken}` },
      signal: getTimeoutSignal(6000),
    });

    if (!authRes.ok) {
      if (authRes.status >= 400 && authRes.status < 500) {
        return res.status(401).json({ ok: false, error: 'Sesion invalida o expirada' });
      }
      return res.status(503).json({
        ok: false,
        failOpen: true,
        status: 'manual_review',
        error: `Error PocketBase (${authRes.status})`,
      });
    }
  } catch (authErr) {
    return res.status(503).json({
      ok: false,
      failOpen: true,
      status: 'manual_review',
      error: `No se pudo validar sesion: ${String(authErr?.message || authErr)}`,
    });
  }

  // 2. Verificar configuracion OpenRouter
  const openRouterKey = cleanEnvValue(process.env.OPENROUTER_API_KEY);
  if (!openRouterKey) {
    return res.status(503).json({
      ok: false,
      failOpen: true,
      error: 'OCR no configurado',
    });
  }

  // 3. Leer y validar payload
  let body;
  try {
    body = await readJsonBody(req);
  } catch (parseErr) {
    const status = parseErr?.statusCode === 413 ? 413 : 400;
    return res.status(status).json({
      ok: false,
      error: status === 413 ? 'Payload demasiado grande (max 3 MB)' : 'JSON invalido',
    });
  }

  const rawDataUrl = typeof body?.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  if (!rawDataUrl || !DATA_URL_REGEX.test(rawDataUrl)) {
    return res.status(400).json({
      ok: false,
      error: 'imageDataUrl invalido. Debe ser JPEG, PNG o WEBP en base64.',
    });
  }

  if (rawDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return res.status(413).json({
      ok: false,
      error: 'La imagen supera el limite aproximado de 3 MB',
    });
  }

  const imageDataUrl = rawDataUrl.replace(/^data:image\/jpg;base64,/i, 'data:image/jpeg;base64,');
  const parsedExpectedBs = parseNumberFlexible(body?.expectedBs);
  const expectedBs = parsedExpectedBs != null && parsedExpectedBs > 0 ? parsedExpectedBs : null;

  // 4. Consultar modelo de vision via OpenRouter (fallback ante 404/retiro de modelo; fail-open)
  const requestedModel = cleanEnvValue(process.env.PAYMENT_VISION_MODEL) || DEFAULT_VISION_MODEL;
  const candidateModels = [
    requestedModel,
    ...FALLBACK_VISION_MODELS.filter((m) => m !== requestedModel),
  ];
  const promptText = [
    'Analiza esta imagen de comprobante de pago bancario venezolano (Pago Movil o transferencia en Bs).',
    'Devuelve UNICAMENTE un objeto JSON valido con las claves exactas:',
    '{',
    '  "isReceipt": boolean,',
    '  "bank": string | null,',
    '  "referenceNumber": string | null,',
    '  "amountBs": number | null,',
    '  "date": string | null,',
    '  "status": string | null,',
    '  "confidence": number,',
    '  "suspicionReasons": string[]',
    '}',
    'Reglas:',
    '- isReceipt es true solo si es realmente un comprobante o captura bancaria de transaccion.',
    '- amountBs debe ser un numero decimal estandar en bolivares (convierte formato venezolano 1.234,56 a 1234.56).',
    '- referenceNumber debe contener solo el codigo o numero de referencia/operacion visible.',
    '- confidence entre 0 y 1.',
    '- En suspicionReasons lista cualquier anomalia (edicion digital, texto borroso, moneda distinta a Bs, operacion rechazada/pendiente, no es comprobante). Si todo esta limpio, usa [].',
  ].join('\n');

  try {
    let lastError = null;
    let orJson = null;
    let usedModel = null;

    for (const model of candidateModels) {
      const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://bodeguita-rosita.vercel.app',
          'X-Title': 'Bodeguita Rosita POS',
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: promptText },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
        signal: getTimeoutSignal(12000),
      });

      if (!orRes.ok) {
        let detail = '';
        try {
          const errText = await orRes.text();
          detail = errText.replace(/\s+/g, ' ').slice(0, 140);
        } catch {
          /* ignorar fallo al leer cuerpo de error */
        }
        lastError = new Error(`OpenRouter HTTP ${orRes.status} (${model})${detail ? `: ${detail}` : ''}`);
        // Reintentar con el siguiente modelo solo si el modelo no existe/no esta disponible
        if (orRes.status === 404 || orRes.status === 400 || orRes.status === 429 || orRes.status >= 500) {
          continue;
        }
        throw lastError;
      }

      orJson = await orRes.json();
      usedModel = model;
      break;
    }

    if (!orJson) {
      throw lastError || new Error('Sin respuesta de los modelos OCR en OpenRouter');
    }

    const rawContent = orJson?.choices?.[0]?.message?.content;
    if (!rawContent || typeof rawContent !== 'string') {
      throw new Error('Respuesta vacia del modelo OCR');
    }

    const extracted = JSON.parse(stripJsonFences(rawContent));
    const result = classifyServerResult({ extracted, expectedBs });
    return res.status(200).json({ ...result, model: usedModel });
  } catch (err) {
    return res.status(200).json({
      ok: false,
      failOpen: true,
      status: 'manual_review',
      error: String(err?.message || err),
    });
  }
}
