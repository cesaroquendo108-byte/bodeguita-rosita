import { API_BASE, parseVeNumber } from './rates.js';

function readAsArrayBufferFallback(blob) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('FileReader no disponible'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Error leyendo archivo'));
    reader.readAsArrayBuffer(blob);
  });
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('FileReader no disponible'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Error leyendo imagen'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Calcula el hash SHA-256 en hexadecimal de un File o Blob usando Web Crypto.
 * Devuelve '' si Web Crypto no esta disponible (ej. contexto HTTP no seguro).
 */
export async function computeFileSha256(fileOrBlob) {
  try {
    if (!fileOrBlob || !globalThis.crypto?.subtle?.digest) {
      return '';
    }

    let buffer;
    if (typeof fileOrBlob.arrayBuffer === 'function') {
      buffer = await fileOrBlob.arrayBuffer();
    } else if (fileOrBlob instanceof ArrayBuffer || ArrayBuffer.isView(fileOrBlob)) {
      buffer = fileOrBlob;
    } else if (typeof Blob !== 'undefined' && fileOrBlob instanceof Blob) {
      buffer = await readAsArrayBufferFallback(fileOrBlob);
    } else {
      return '';
    }

    const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image API no disponible'));
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo decodificar la imagen'));
    img.src = src;
  });
}

/**
 * Comprime y redimensiona un capture de comprobante en el navegador a JPEG dataUrl.
 */
export async function compressReceiptToDataUrl(
  file,
  { maxWidth = 1080, quality = 0.78 } = {},
) {
  if (!file) {
    throw new Error('Archivo de comprobante invalido');
  }
  if (typeof file === 'string' && file.startsWith('data:image/')) {
    return file;
  }
  if (typeof document === 'undefined') {
    throw new Error('Entorno sin DOM para comprimir imagen');
  }

  const targetMaxW = Math.max(120, Number(maxWidth) || 1080);
  const targetQuality = Math.min(0.95, Math.max(0.1, Number(quality) || 0.78));

  let objectUrl = '';
  let img;
  try {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(file);
      img = await loadImageElement(objectUrl);
    } else {
      const rawDataUrl = await readAsDataUrl(file);
      img = await loadImageElement(rawDataUrl);
    }

    const srcW = img.naturalWidth || img.width || targetMaxW;
    const srcH = img.naturalHeight || img.height || targetMaxW;
    const scale = srcW > targetMaxW ? targetMaxW / srcW : 1;
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return await readAsDataUrl(file);
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);

    const compressed = canvas.toDataURL('image/jpeg', targetQuality);
    return compressed && compressed.startsWith('data:image/')
      ? compressed
      : await readAsDataUrl(file);
  } catch {
    return await readAsDataUrl(file);
  } finally {
    if (objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        /* noop */
      }
    }
  }
}

/**
 * Clasifica localmente el resultado OCR y checks antifraude de un comprobante.
 * Funcion pura sin dependencias de DOM, verificable directamente en Node.
 */
export function classifyPaymentReceipt({
  expectedBs,
  extractedBs,
  reference,
  isDuplicateSha = false,
  isDuplicateRef = false,
  isReceipt = true,
  tolerance = 1,
} = {}) {
  if (isDuplicateSha) {
    return {
      status: 'duplicate',
      reason: 'Este archivo de comprobante ya fue registrado previamente.',
    };
  }

  const cleanRef = String(reference ?? '').trim();
  if (isDuplicateRef) {
    return {
      status: 'duplicate',
      reason: cleanRef
        ? `La referencia ${cleanRef} ya fue utilizada en otro pago.`
        : 'Esta referencia de pago ya fue utilizada previamente.',
    };
  }

  if (!isReceipt) {
    return {
      status: 'manual_review',
      reason: 'La imagen no se reconoce claramente como un comprobante de pago.',
    };
  }

  const extracted = parseVeNumber(extractedBs, Number.NaN);
  if (!Number.isFinite(extracted) || extracted <= 0) {
    return {
      status: 'manual_review',
      reason: 'No se pudo extraer un monto valido en bolivares del comprobante.',
    };
  }

  const expected = parseVeNumber(expectedBs, Number.NaN);
  if (!Number.isFinite(expected) || expected <= 0) {
    return {
      status: 'manual_review',
      reason: 'No hay monto esperado en bolivares para validar el comprobante.',
    };
  }

  const tolNum = Number(tolerance);
  const effectiveTolerance = Number.isFinite(tolNum) && tolNum >= 0 ? tolNum : 1;

  if (Math.abs(extracted - expected) > effectiveTolerance) {
    return {
      status: 'amount_mismatch',
      reason: `El monto del comprobante (Bs. ${extracted.toFixed(2)}) difiere del esperado (Bs. ${expected.toFixed(2)}).`,
    };
  }

  if (!cleanRef || cleanRef.length < 4) {
    return {
      status: 'manual_review',
      reason: 'No se pudo leer la referencia completa del comprobante.',
    };
  }

  return {
    status: 'verified',
    reason: 'Comprobante y monto verificados dentro de tolerancia.',
  };
}

/**
 * Calcula SHA-256, comprime el comprobante y consulta `/api/verify-payment`.
 * Opera de forma fail-open ante caidas de red, timeout o configuracion.
 */
export async function verifyPaymentProofClient({ file, expectedBs, pbToken } = {}) {
  const sha256Hash = await computeFileSha256(file);

  if (!file) {
    return {
      ok: false,
      failOpen: true,
      status: 'manual_review',
      sha256Hash,
      error: 'Archivo de comprobante no proporcionado',
    };
  }

  let controller;
  let timeoutId;

  try {
    const imageDataUrl = await compressReceiptToDataUrl(file);
    controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (controller) {
      timeoutId = setTimeout(() => controller.abort(new Error('Timeout OCR (14s)')), 14000);
    }

    const headers = { 'Content-Type': 'application/json' };
    const cleanToken = String(pbToken || '').trim();
    if (cleanToken) {
      headers.Authorization = `Bearer ${cleanToken}`;
    }

    const res = await fetch(`${API_BASE}/api/verify-payment`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ imageDataUrl, expectedBs }),
      ...(controller ? { signal: controller.signal } : {}),
    });

    const data = await res.json().catch(() => null);

    if (!res.ok || !data || data.ok === false) {
      return {
        ...(data && typeof data === 'object' ? data : {}),
        ok: false,
        failOpen: true,
        status: data?.status || 'manual_review',
        sha256Hash,
        error: data?.error || `HTTP ${res.status}`,
      };
    }

    return {
      ...data,
      ok: true,
      sha256Hash,
    };
  } catch (err) {
    return {
      ok: false,
      failOpen: true,
      status: 'manual_review',
      sha256Hash,
      error: String(err?.message || err),
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
