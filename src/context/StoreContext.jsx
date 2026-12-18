import {
  createContext,
  createElement,
  useContext,
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import { INITIAL_CATALOG, CATEGORIES } from '../data/catalogSeed.js';
import pb, {
  ORG_ID,
  pbUser,
  loginPassword as pbLoginPassword,
  registerUser as pbRegisterUser,
  loginGoogle as pbLoginGoogle,
  logoutPB,
  requestPasswordReset as pbRequestPasswordReset,
  confirmPasswordReset as pbConfirmPasswordReset,
  getLoginAvailability,
  fetchRole,
  listRoles as pbListRoles,
  setRole as pbSetRole,
  removeRole as pbRemoveRole,
  listUsers as pbListUsers,
  loadDataset,
  saveDataset,
  subscribeDatasets,
  pingPB,
  uploadProductMedia as pbUploadProductMedia,
} from '../lib/pocketbase.js';
import { can, ACTIONS } from '../lib/permissions.js';
import {
  fetchBcvRate,
  fetchParaleloRef,
  round2,
  formatUsd,
  formatBs,
} from '../lib/rates.js';

const StoreContext = createContext(null);

const OWNER_EMAIL = 'cesaroquendo10@gmail.com';
const DATASETS = ['products', 'sales', 'customers', 'expenses', 'movements', 'settings'];

const LS_KEYS = {
  products: 'piro_v1_products',
  sales: 'piro_v1_sales',
  customers: 'piro_v1_customers',
  expenses: 'piro_v1_expenses',
  movements: 'piro_v1_movements',
  settings: 'piro_v1_settings',
  pendingSync: 'piro_v1_pending_sync',
  demo: 'piro_v1_demo',
};

export const DEFAULT_PAGO_MOVIL_ACCOUNTS = [
  {
    id: 'pm_mama',
    label: 'Mama',
    bank: 'BDV',
    phone: '04122667936',
    cedula: '11165218',
    active: true,
  },
  {
    id: 'pm_papa',
    label: 'Papa',
    bank: 'BDV',
    phone: '04125656452',
    cedula: '6218460',
    active: true,
  },
];

export const DEFAULT_SETTINGS = {
  businessName: 'Bodeguita Rosita',
  rif: '',
  phone: '',
  address: '',
  pagoMovilBanco: 'BDV',
  pagoMovilTelefono: '04122667936',
  pagoMovilCedula: '11165218',
  pagoMovilAccounts: DEFAULT_PAGO_MOVIL_ACCOUNTS,
  rateBcv: 940.77,
  rateParalelo: 1076.04,
  defaultRateMode: 'bcv',
  rateUpdatedAt: '',
  whatsappFooter: 'Gracias por su compra.',
};

const EMPTY_PENDING = { dirty: {}, deleted: {} };

let _idSeq = 0;
function makeId(prefix = 'id_') {
  _idSeq = (_idSeq + 1) % 1000000;
  const rand = Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, '0');
  return `${prefix}${Date.now()}_${_idSeq}_${rand}`;
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function posNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function nonNegNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function safeRound2(value) {
  return round2(num(value, 0));
}

export function normalizePagoMovilAccounts(rawAccounts, legacy = {}) {
  if (Array.isArray(rawAccounts) && rawAccounts.length > 0) {
    const clean = rawAccounts
      .filter((acc) => acc && typeof acc === 'object')
      .map((acc, idx) => ({
        id: String(acc.id || `pm_${idx + 1}`).trim(),
        label: String(acc.label || `Cuenta ${idx + 1}`).trim(),
        bank: String(acc.bank || acc.banco || '').trim(),
        phone: String(acc.phone || acc.telefono || '').trim(),
        cedula: String(acc.cedula || acc.doc || acc.rif || '').trim(),
        active: acc.active !== false,
      }))
      .filter((acc) => acc.label || acc.phone || acc.cedula || acc.bank);
    if (clean.length > 0) return clean;
  }

  const legBank = String(legacy?.pagoMovilBanco || '').trim();
  const legPhone = String(legacy?.pagoMovilTelefono || '').trim();
  const legCedula = String(legacy?.pagoMovilCedula || '').trim();
  if (legBank || legPhone || legCedula) {
    return [
      {
        id: 'pm_principal',
        label: 'Principal',
        bank: legBank,
        phone: legPhone,
        cedula: legCedula,
        active: true,
      },
    ];
  }

  return DEFAULT_PAGO_MOVIL_ACCOUNTS.map((acc) => ({ ...acc }));
}

export function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = { ...DEFAULT_SETTINGS, ...src };
  const pagoMovilAccounts = normalizePagoMovilAccounts(src.pagoMovilAccounts, src);
  const primaryPm = pagoMovilAccounts.find((a) => a.active) || pagoMovilAccounts[0] || {};
  const rawName = String(merged.businessName || '').trim();
  const businessName =
    !rawName || rawName === 'PiroControl' ? DEFAULT_SETTINGS.businessName : rawName;
  const whatsappFooter =
    merged.whatsappFooter === undefined || merged.whatsappFooter === null
      ? DEFAULT_SETTINGS.whatsappFooter
      : String(merged.whatsappFooter).trim();
  return {
    ...merged,
    businessName,
    rif: String(merged.rif || '').trim(),
    phone: String(merged.phone || '').trim(),
    address: String(merged.address || '').trim(),
    pagoMovilAccounts,
    pagoMovilBanco: String(primaryPm.bank || merged.pagoMovilBanco || '').trim(),
    pagoMovilTelefono: String(primaryPm.phone || merged.pagoMovilTelefono || '').trim(),
    pagoMovilCedula: String(primaryPm.cedula || merged.pagoMovilCedula || '').trim(),
    rateBcv: posNum(merged.rateBcv, DEFAULT_SETTINGS.rateBcv),
    rateParalelo: posNum(merged.rateParalelo, DEFAULT_SETTINGS.rateParalelo),
    defaultRateMode: merged.defaultRateMode === 'paralelo' ? 'paralelo' : 'bcv',
    rateUpdatedAt: String(merged.rateUpdatedAt || '').trim(),
    whatsappFooter,
  };
}

function normText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normPhone(value) {
  return String(value || '').replace(/[^\d+]/g, '').trim();
}

function readLocal(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (raw === null || raw === undefined) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (value === undefined || value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignorar error de almacenamiento (cuota llena o modo privado)
  }
}

function readCachedSessionRole(email) {
  try {
    if (!email || typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage.getItem(`piro_role_${email.toLowerCase()}`) || null;
  } catch {
    return null;
  }
}

function writeCachedSessionRole(email, role) {
  try {
    if (!email || typeof window === 'undefined' || !window.sessionStorage) return;
    if (role) {
      window.sessionStorage.setItem(`piro_role_${email.toLowerCase()}`, role);
    }
  } catch {
    // Ignorar
  }
}

function normalizePendingState(raw) {
  if (!raw || typeof raw !== 'object') return { dirty: {}, deleted: {} };
  if (raw.dirty && typeof raw.dirty === 'object') {
    return {
      dirty: { ...raw.dirty },
      deleted: raw.deleted && typeof raw.deleted === 'object' ? { ...raw.deleted } : {},
    };
  }
  const dirty = {};
  for (const name of DATASETS) {
    if (raw[name]) dirty[name] = true;
  }
  return { dirty, deleted: {} };
}

function normalizeRoleValue(rawRole, email) {
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (cleanEmail && cleanEmail === OWNER_EMAIL) return 'admin';
  const r = String(rawRole || 'regular').toLowerCase().trim();
  if (r === 'admin' || r === 'owner') return 'admin';
  if (r === 'collaborator' || r === 'colaborador' || r === 'editor') return 'collaborator';
  return 'regular';
}

function normalizeProofRef(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function assertCanPerform(role, action) {
  if (!can(role, action)) {
    throw new Error('Solo un administrador puede realizar esta accion.');
  }
}

function extractRateValue(res) {
  if (typeof res === 'number') return posNum(res, 0);
  if (res && typeof res === 'object') {
    return posNum(res.rate ?? res.exchangeRate ?? res.promedio ?? res.price ?? res.value, 0);
  }
  return 0;
}

function extractRateDate(res) {
  if (res && typeof res === 'object' && res.date) return String(res.date);
  return new Date().toISOString();
}

function cloneInitialCatalog() {
  return (Array.isArray(INITIAL_CATALOG) ? INITIAL_CATALOG : []).map((item) => ({
    ...item,
    activo: item?.activo !== false,
    stockUnidades: nonNegNum(item?.stockUnidades, 0),
    unidadesPorCaja: Math.max(1, Math.floor(num(item?.unidadesPorCaja, 1))),
  }));
}

function getProductName(prod) {
  return String(prod?.nombre || prod?.name || prod?.nombre_producto || 'Producto').trim();
}

function getUnitsPerBox(prod) {
  const n = Math.floor(num(prod?.unidadesPorCaja ?? prod?.unitsPerBox, 1));
  return n >= 1 ? n : 1;
}

function getUnitPriceUsd(prod) {
  return safeRound2(
    nonNegNum(
      prod?.precioUnidadUsd ??
        prod?.priceUnitUsd ??
        prod?.precioUnidad ??
        prod?.priceUsd ??
        prod?.precioUsd,
      0,
    ),
  );
}

function getBoxPriceUsd(prod) {
  const explicit = nonNegNum(
    prod?.precioCajaUsd ?? prod?.priceBoxUsd ?? prod?.precioCaja ?? prod?.boxPriceUsd,
    0,
  );
  if (explicit > 0) return safeRound2(explicit);
  return safeRound2(getUnitPriceUsd(prod) * getUnitsPerBox(prod));
}

function getUnitCostUsd(prod) {
  const explicitUnit = nonNegNum(
    prod?.costoUnidadUsd ?? prod?.costUnitUsd ?? prod?.costoUnidad,
    0,
  );
  if (explicitUnit > 0) return safeRound2(explicitUnit);
  const boxCost = nonNegNum(prod?.costoCajaUsd ?? prod?.costBoxUsd ?? prod?.costoCaja, 0);
  if (boxCost > 0) return safeRound2(boxCost / getUnitsPerBox(prod));
  return 0;
}

function mergePendingDataset(name, localData, serverData, deletedIds = []) {
  if (serverData === undefined || serverData === null) return localData;

  if (name === 'settings') {
    const srvObj = serverData && typeof serverData === 'object' ? serverData : {};
    const locObj = localData && typeof localData === 'object' ? localData : {};
    return normalizeSettings({ ...srvObj, ...locObj });
  }

  if (Array.isArray(localData) && Array.isArray(serverData)) {
    const deletedSet = new Set(Array.isArray(deletedIds) ? deletedIds : []);
    const merged = [];
    const seenIds = new Set();

    // Conservar elementos locales primero en su orden (manteniendo cambios offline)
    for (const localItem of localData) {
      if (!localItem || !localItem.id) {
        merged.push(localItem);
        continue;
      }
      seenIds.add(localItem.id);
      merged.push(localItem);
    }

    // Incorporar registros creados en otro dispositivo que no fueron eliminados localmente
    for (const serverItem of serverData) {
      if (!serverItem || !serverItem.id) continue;
      if (seenIds.has(serverItem.id) || deletedSet.has(serverItem.id)) continue;
      merged.push(serverItem);
    }

    return merged;
  }

  return localData;
}

function formatDateTimeShort(iso) {
  try {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return String(iso || '');
    return d.toLocaleString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso || '');
  }
}

function formatDateShort(iso) {
  try {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return String(iso || '');
    return d.toLocaleDateString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return String(iso || '');
  }
}

const KNOWN_MOVEMENT_TYPES = new Set(['entrada', 'salida', 'ajuste', 'venta', 'anulacion']);

const PAYMENT_METHOD_LABELS = {
  efectivo_usd: 'Efectivo USD',
  efectivo_bs: 'Efectivo Bs',
  pago_movil: 'Pago Movil',
  transferencia: 'Transferencia',
  punto: 'Punto de Venta',
  zelle: 'Zelle',
  binance: 'Binance / USDT',
  mixto: 'Pago Mixto',
  fiado: 'Credito / Fiado',
};

function formatPaymentMethodLabel(method) {
  const key = String(method || '').toLowerCase().trim();
  return PAYMENT_METHOD_LABELS[key] || String(method || 'Efectivo USD');
}

export function normalizePaymentSplits(rawSplits, fallbackRate) {
  if (!Array.isArray(rawSplits)) return [];
  const rateDefault = posNum(fallbackRate, DEFAULT_SETTINGS.rateBcv);
  const out = [];
  for (const sp of rawSplits) {
    if (!sp || typeof sp !== 'object') continue;
    const method = String(sp.method || 'efectivo_usd').trim() || 'efectivo_usd';
    const rawRate = posNum(sp.rateApplied ?? sp.rate, rateDefault);
    const rateApplied = safeRound2(rawRate);
    const hasUsd =
      sp.amountUsd !== undefined && sp.amountUsd !== null && sp.amountUsd !== '';
    const hasBs =
      sp.amountBs !== undefined && sp.amountBs !== null && sp.amountBs !== '';
    let amountUsd = hasUsd ? safeRound2(nonNegNum(sp.amountUsd, 0)) : 0;
    let amountBs = hasBs ? safeRound2(nonNegNum(sp.amountBs, 0)) : 0;

    if (amountUsd <= 0 && amountBs > 0 && rawRate > 0) {
      amountUsd = safeRound2(amountBs / rawRate);
    }
    if (amountBs <= 0 && amountUsd > 0 && rawRate > 0) {
      amountBs = safeRound2(amountUsd * rawRate);
    }
    if (amountUsd <= 0 && amountBs <= 0) continue;

    const accountId =
      sp.accountId !== undefined && sp.accountId !== null ? String(sp.accountId).trim() : '';
    const accountLabel =
      sp.accountLabel !== undefined && sp.accountLabel !== null
        ? String(sp.accountLabel).trim()
        : '';

    out.push({
      method,
      amountUsd,
      amountBs,
      rateApplied,
      ref: String(sp.ref ?? sp.reference ?? '').trim(),
      ...(accountId ? { accountId } : {}),
      ...(accountLabel ? { accountLabel } : {}),
    });
  }
  return out;
}

function formatPagoMovilLines(cfg) {
  const accounts = Array.isArray(cfg?.pagoMovilAccounts)
    ? cfg.pagoMovilAccounts.filter((a) => a && a.active !== false && (a.phone || a.cedula || a.bank))
    : [];

  if (accounts.length > 0) {
    const lines = ['Datos Pago Movil:'];
    for (const acc of accounts) {
      const parts = [];
      if (acc.bank) parts.push(acc.bank);
      if (acc.phone) parts.push(`Tel ${acc.phone}`);
      if (acc.cedula) parts.push(`CI ${acc.cedula}`);
      lines.push(`- ${acc.label || 'Cuenta'}: ${parts.join(' | ')}`);
    }
    return lines;
  }

  const banco = String(cfg?.pagoMovilBanco || '').trim();
  const telefono = String(cfg?.pagoMovilTelefono || '').trim();
  const cedula = String(cfg?.pagoMovilCedula || '').trim();
  if (!banco && !telefono && !cedula) return [];
  const parts = [];
  if (banco) parts.push(`Banco: ${banco}`);
  if (telefono) parts.push(`Tel: ${telefono}`);
  if (cedula) parts.push(`Doc: ${cedula}`);
  return ['Datos Pago Movil:', parts.join(' | ')];
}

export function computeSaleDraft(
  payload,
  {
    products = [],
    sales = [],
    customers = [],
    settings = DEFAULT_SETTINGS,
    rateMode = 'bcv',
    user = null,
    nowIso = new Date().toISOString(),
  } = {},
) {
  const rawItems = Array.isArray(payload?.items) ? payload.items : [];
  if (!rawItems.length) {
    throw new Error('Agrega al menos un producto para registrar la venta.');
  }

  const productList = Array.isArray(products) ? products : [];
  const salesList = Array.isArray(sales) ? sales : [];
  const customerList = Array.isArray(customers) ? customers : [];
  const cfg = normalizeSettings(settings);

  const prodMap = new Map(productList.map((p) => [p.id, p]));
  const stockCursor = new Map();
  const lineItems = [];
  const newMovements = [];

  for (const rawItem of rawItems) {
    const qty = nonNegNum(rawItem?.qty, 0);
    if (qty <= 0) continue;

    const prod = prodMap.get(rawItem?.productId);
    if (!prod) {
      throw new Error('Uno de los productos seleccionados ya no existe en inventario.');
    }

    const mode = rawItem?.mode === 'caja' ? 'caja' : 'unidad';
    const unitsPerBox = Math.max(1, getUnitsPerBox(prod));
    const factorUnidades = mode === 'caja' ? unitsPerBox : 1;
    const unitsDeducted = qty * factorUnidades;

    const overridePrice = rawItem?.customUnitPriceUsd ?? rawItem?.unitPriceUsd;
    const hasCustomPrice =
      overridePrice !== undefined &&
      overridePrice !== null &&
      overridePrice !== '';
    const unitPriceUsd = hasCustomPrice
      ? safeRound2(nonNegNum(overridePrice, 0))
      : mode === 'caja'
        ? getBoxPriceUsd(prod)
        : getUnitPriceUsd(prod);

    const lineTotalUsd = safeRound2(qty * unitPriceUsd);
    const unitCostUsd = safeRound2(getUnitCostUsd(prod) * factorUnidades);

    const currentStock = stockCursor.has(prod.id)
      ? stockCursor.get(prod.id)
      : num(prod.stockUnidades, 0);
    const nextStock = Math.max(0, currentStock - unitsDeducted);
    stockCursor.set(prod.id, nextStock);

    const itemName = getProductName(prod);
    lineItems.push({
      productId: prod.id,
      name: itemName,
      productName: itemName,
      foto: prod.foto || '',
      category: prod.category || prod.categoria || '',
      mode,
      qty,
      unidadesPorCaja: unitsPerBox,
      factorUnidades,
      unitsDeducted,
      unitsDelta: unitsDeducted,
      unitPriceUsd,
      unitCostUsd,
      subtotalUsd: lineTotalUsd,
      lineTotalUsd,
    });

    newMovements.push({
      id: makeId('mov_'),
      productId: prod.id,
      productName: itemName,
      type: 'venta',
      deltaUnits: nextStock - currentStock,
      previousStock: currentStock,
      newStock: nextStock,
      reason: '',
      userEmail: user?.email || '',
      userName: user?.name || '',
      createdAt: nowIso,
    });
  }

  if (!lineItems.length) {
    throw new Error('Las cantidades de la venta deben ser mayores a cero.');
  }

  let maxFolioNum = 0;
  for (const s of salesList) {
    const match = /^V-(\d+)$/i.exec(String(s?.folio || '').trim());
    if (match) {
      const val = parseInt(match[1], 10);
      if (Number.isFinite(val) && val > maxFolioNum) maxFolioNum = val;
    }
  }
  const nextFolioNum = Math.max(maxFolioNum + 1, salesList.length + 1);
  const folio = `V-${String(nextFolioNum).padStart(4, '0')}`;

  for (const m of newMovements) {
    m.reason = `Venta ${folio}`;
    m.folio = folio;
  }

  const subtotalUsd = safeRound2(
    lineItems.reduce((sum, it) => sum + num(it.lineTotalUsd, 0), 0),
  );
  const discountUsd = safeRound2(
    Math.min(subtotalUsd, nonNegNum(payload?.discountUsd, 0)),
  );
  const totalUsd = safeRound2(Math.max(0, subtotalUsd - discountUsd));

  const usedRateMode =
    payload?.rateMode === 'paralelo' ||
    (payload?.rateMode !== 'bcv' && rateMode === 'paralelo')
      ? 'paralelo'
      : 'bcv';
  const defaultForMode =
    usedRateMode === 'paralelo'
      ? posNum(cfg.rateParalelo, DEFAULT_SETTINGS.rateParalelo)
      : posNum(cfg.rateBcv, DEFAULT_SETTINGS.rateBcv);
  const rateApplied = posNum(
    payload?.customRate ?? payload?.rate ?? payload?.rateUsed,
    defaultForMode,
  );
  const totalBs = safeRound2(totalUsd * rateApplied);

  const paymentMethod = String(payload?.paymentMethod || 'efectivo_usd').trim();
  const isFiado = paymentMethod === 'fiado';
  const paymentSplits =
    paymentMethod === 'mixto'
      ? normalizePaymentSplits(payload?.paymentSplits, rateApplied)
      : [];
  const pmSplit = paymentSplits.find(
    (sp) => sp.method === 'pago_movil' && (sp.accountId || sp.accountLabel),
  );
  const rawPmAccountId = payload?.pagoMovilAccountId ?? pmSplit?.accountId ?? '';
  const rawPmAccountLabel = payload?.pagoMovilAccountLabel ?? pmSplit?.accountLabel ?? '';
  const pagoMovilAccountId =
    rawPmAccountId !== undefined && rawPmAccountId !== null
      ? String(rawPmAccountId).trim()
      : '';
  let pagoMovilAccountLabel =
    rawPmAccountLabel !== undefined && rawPmAccountLabel !== null
      ? String(rawPmAccountLabel).trim()
      : '';
  if (pagoMovilAccountId && !pagoMovilAccountLabel) {
    const matchedPm = Array.isArray(cfg.pagoMovilAccounts)
      ? cfg.pagoMovilAccounts.find((a) => a && a.id === pagoMovilAccountId)
      : null;
    if (matchedPm?.label) {
      pagoMovilAccountLabel = String(matchedPm.label).trim();
    }
  }
  let paymentRef = String(payload?.paymentRef ?? payload?.reference ?? '').trim();

  if (paymentMethod === 'mixto' && !paymentRef && paymentSplits.length > 0) {
    const refParts = paymentSplits
      .filter((sp) => sp.ref)
      .map((sp) => `${formatPaymentMethodLabel(sp.method)}: ${sp.ref}`);
    if (refParts.length > 0) {
      paymentRef = refParts.join(' | ');
    }
  }

  const receivedUsd = safeRound2(nonNegNum(payload?.receivedUsd, 0));
  const changeUsd = safeRound2(nonNegNum(payload?.changeUsd, 0));
  const changeBs = safeRound2(
    nonNegNum(payload?.changeBs, changeUsd > 0 ? changeUsd * rateApplied : 0),
  );
  const saleNotes = String(payload?.notes ?? payload?.note ?? '').trim();
  const paymentProofHash = String(payload?.paymentProofHash ?? payload?.proofHash ?? '').trim();
  const rawProofMeta = payload?.paymentProofMeta ?? payload?.proofMeta ?? null;
  const hasProofMeta = Boolean(
    rawProofMeta && (typeof rawProofMeta !== 'object' || Object.keys(rawProofMeta).length > 0),
  );

  let paidUsd = totalUsd;
  let balanceDueUsd = 0;
  let status = 'pagada';
  const payments = [];

  if (isFiado) {
    const rawPaid = nonNegNum(payload?.paidUsd, 0);
    paidUsd = safeRound2(Math.min(totalUsd, rawPaid));
    balanceDueUsd = safeRound2(Math.max(0, totalUsd - paidUsd));
    if (balanceDueUsd <= 0.009) {
      balanceDueUsd = 0;
      paidUsd = totalUsd;
      status = 'fiado_pagado';
    } else {
      status = 'fiado_pendiente';
    }

    if (paidUsd > 0) {
      const initialMethod = String(payload?.initialPaymentMethod || 'efectivo_usd').trim();
      payments.push({
        id: makeId('pay_'),
        amountUsd: paidUsd,
        amountBs: safeRound2(paidUsd * rateApplied),
        rateApplied,
        method: initialMethod || 'efectivo_usd',
        ref: paymentRef,
        notes: 'Abono inicial',
        recordedBy: user?.email || '',
        createdAt: nowIso,
        ...(pagoMovilAccountId ? { accountId: pagoMovilAccountId } : {}),
        ...(pagoMovilAccountLabel ? { accountLabel: pagoMovilAccountLabel } : {}),
        ...(paymentProofHash ? { proofHash: paymentProofHash } : {}),
        ...(hasProofMeta ? { proofMeta: rawProofMeta } : {}),
      });
    }
  }

  const customerId = String(payload?.customerId || '').trim();
  let customerName = String(payload?.customerName || '').trim();
  let customerPhone = String(payload?.customerPhone || '').trim();

  if (customerId) {
    const existingCus = customerList.find((c) => c.id === customerId);
    if (existingCus) {
      if (!customerName) customerName = existingCus.name || '';
      if (!customerPhone) customerPhone = existingCus.phone || '';
    }
  }

  const sale = {
    id: makeId('sale_'),
    folio,
    items: lineItems,
    subtotalUsd,
    discountUsd,
    totalUsd,
    rateMode: usedRateMode,
    rateApplied,
    rate: rateApplied,
    rateUsed: rateApplied,
    totalBs,
    paymentMethod,
    ...(pagoMovilAccountId ? { pagoMovilAccountId } : {}),
    ...(pagoMovilAccountLabel ? { pagoMovilAccountLabel } : {}),
    ...(paymentProofHash ? { paymentProofHash } : {}),
    ...(hasProofMeta ? { paymentProofMeta: rawProofMeta } : {}),
    paymentSplits,
    paymentRef,
    reference: paymentRef,
    receivedUsd,
    changeUsd,
    changeBs,
    paidUsd,
    balanceDueUsd,
    balanceUsd: balanceDueUsd,
    payments,
    status,
    customerId,
    customerName,
    customerPhone,
    notes: saleNotes,
    note: saleNotes,
    sellerEmail: user?.email || '',
    sellerName: user?.name || '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextProducts = productList.map((p) =>
    stockCursor.has(p.id)
      ? { ...p, stockUnidades: stockCursor.get(p.id), updatedAt: nowIso }
      : p,
  );

  return {
    sale,
    nextProducts,
    movements: newMovements,
    stockUpdates: Object.fromEntries(stockCursor),
  };
}

export function applyDebtPaymentDraft(
  sale,
  {
    amountUsd,
    method = 'efectivo_usd',
    ref = '',
    notes = '',
    accountId = '',
    accountLabel = '',
    proofHash = '',
    paymentProofHash = '',
    proofMeta = null,
    paymentProofMeta = null,
  } = {},
  {
    settings = DEFAULT_SETTINGS,
    rateMode = 'bcv',
    user = null,
    nowIso = new Date().toISOString(),
  } = {},
) {
  if (!sale || sale.status === 'anulada') return null;

  const enteredUsd = safeRound2(nonNegNum(amountUsd, 0));
  if (enteredUsd <= 0) {
    throw new Error('El monto del abono debe ser mayor a cero.');
  }

  const totalUsd = safeRound2(nonNegNum(sale.totalUsd, 0));
  const existingPayments = Array.isArray(sale.payments) ? sale.payments : [];
  const sumExistingPayments = safeRound2(
    existingPayments.reduce((acc, p) => acc + nonNegNum(p?.amountUsd, 0), 0),
  );
  const baseUnrecordedPaid = safeRound2(
    Math.max(0, nonNegNum(sale.paidUsd, 0) - sumExistingPayments),
  );
  const currentBalance = safeRound2(
    Math.max(0, totalUsd - (baseUnrecordedPaid + sumExistingPayments)),
  );

  const appliedUsd =
    currentBalance > 0 ? safeRound2(Math.min(enteredUsd, currentBalance)) : enteredUsd;

  const cfg = normalizeSettings(settings);
  const currentRate = posNum(
    rateMode === 'paralelo' ? cfg.rateParalelo : cfg.rateBcv,
    posNum(sale.rateApplied, DEFAULT_SETTINGS.rateBcv),
  );

  const cleanMethod = String(method || 'efectivo_usd').trim() || 'efectivo_usd';
  const cleanAccountId =
    cleanMethod === 'pago_movil' && accountId !== undefined && accountId !== null
      ? String(accountId).trim()
      : '';
  let cleanAccountLabel =
    cleanMethod === 'pago_movil' && accountLabel !== undefined && accountLabel !== null
      ? String(accountLabel).trim()
      : '';
  if (cleanAccountId && !cleanAccountLabel) {
    const matchedPm = Array.isArray(cfg.pagoMovilAccounts)
      ? cfg.pagoMovilAccounts.find((a) => a && a.id === cleanAccountId)
      : null;
    if (matchedPm?.label) {
      cleanAccountLabel = String(matchedPm.label).trim();
    }
  }

  const cleanProofHash = String(proofHash || paymentProofHash || '').trim();
  const rawProofMeta = proofMeta ?? paymentProofMeta ?? null;
  const hasProofMeta = Boolean(
    rawProofMeta && (typeof rawProofMeta !== 'object' || Object.keys(rawProofMeta).length > 0),
  );

  const paymentRecord = {
    id: makeId('pay_'),
    amountUsd: appliedUsd,
    amountBs: safeRound2(appliedUsd * currentRate),
    rateApplied: currentRate,
    method: cleanMethod,
    ref: String(ref || '').trim(),
    notes: String(notes || '').trim(),
    recordedBy: user?.email || '',
    createdAt: nowIso,
    ...(cleanAccountId ? { accountId: cleanAccountId } : {}),
    ...(cleanAccountLabel ? { accountLabel: cleanAccountLabel } : {}),
    ...(cleanProofHash ? { proofHash: cleanProofHash } : {}),
    ...(hasProofMeta ? { proofMeta: rawProofMeta } : {}),
  };

  const nextPayments = [...existingPayments, paymentRecord];
  const nextPaidUsd = safeRound2(
    Math.min(
      totalUsd,
      baseUnrecordedPaid +
        nextPayments.reduce((acc, p) => acc + nonNegNum(p?.amountUsd, 0), 0),
    ),
  );
  let nextBalanceDueUsd = safeRound2(Math.max(0, totalUsd - nextPaidUsd));
  let nextStatus = 'fiado_pendiente';

  if (nextBalanceDueUsd <= 0.01) {
    nextBalanceDueUsd = 0;
    nextStatus = 'fiado_pagado';
  }

  return {
    ...sale,
    payments: nextPayments,
    paidUsd: nextStatus === 'fiado_pagado' ? totalUsd : nextPaidUsd,
    balanceDueUsd: nextBalanceDueUsd,
    balanceUsd: nextBalanceDueUsd,
    status: nextStatus,
    updatedAt: nowIso,
  };
}

export function restoreStockFromVoid(
  sale,
  products = [],
  { reason = '', user = null, nowIso = new Date().toISOString() } = {},
) {
  if (!sale || sale.status === 'anulada') return null;

  const productList = Array.isArray(products) ? products : [];
  const prodMap = new Map(productList.map((p) => [p.id, p]));
  const stockCursor = new Map();
  const restoreMovements = [];

  for (const item of Array.isArray(sale.items) ? sale.items : []) {
    const unitsToRestore =
      nonNegNum(item?.unitsDeducted, 0) ||
      nonNegNum(item?.qty, 0) * Math.max(1, num(item?.factorUnidades, 1));
    if (unitsToRestore <= 0) continue;

    const prod = prodMap.get(item.productId);
    if (!prod) continue;

    const currentStock = stockCursor.has(prod.id)
      ? stockCursor.get(prod.id)
      : num(prod.stockUnidades, 0);
    const nextStock = currentStock + unitsToRestore;
    stockCursor.set(prod.id, nextStock);

    restoreMovements.push({
      id: makeId('mov_'),
      productId: prod.id,
      productName: getProductName(prod),
      type: 'anulacion',
      deltaUnits: unitsToRestore,
      previousStock: currentStock,
      newStock: nextStock,
      reason: `Anulacion ${sale.folio || sale.id}${reason ? `: ${reason}` : ''}`,
      folio: sale.folio || '',
      userEmail: user?.email || '',
      userName: user?.name || '',
      createdAt: nowIso,
    });
  }

  const updatedSale = {
    ...sale,
    status: 'anulada',
    cancelReason: String(reason || '').trim(),
    cancelledAt: nowIso,
    cancelledBy: user?.email || '',
    updatedAt: nowIso,
  };

  const nextProducts = productList.map((p) =>
    stockCursor.has(p.id)
      ? { ...p, stockUnidades: stockCursor.get(p.id), updatedAt: nowIso }
      : p,
  );

  return {
    sale: updatedSale,
    nextProducts,
    movements: restoreMovements,
    restoredCount: stockCursor.size,
  };
}

export function buildReceiptTextFromData(sale, settings = DEFAULT_SETTINGS, activeRate) {
  if (!sale) return '';
  const cfg = normalizeSettings(settings);
  const businessTitle = String(cfg.businessName || 'Bodeguita Rosita').trim().toUpperCase();
  const divider = '----------------------------------------';
  const lines = [businessTitle];

  if (cfg.rif) lines.push(`RIF: ${cfg.rif}`);
  if (cfg.phone) lines.push(`Tel: ${cfg.phone}`);
  if (cfg.address) lines.push(cfg.address);

  lines.push(divider);
  lines.push(`COMPROBANTE DE VENTA: ${sale.folio || sale.id}`);
  if (sale.status === 'anulada') lines.push('ESTADO: ANULADA');
  lines.push(`Fecha: ${formatDateTimeShort(sale.createdAt)}`);
  lines.push(
    `Cliente: ${sale.customerName || 'Cliente general'}${
      sale.customerPhone ? ` (${sale.customerPhone})` : ''
    }`,
  );
  lines.push(divider);

  const items = Array.isArray(sale.items) ? sale.items : [];
  for (const item of items) {
    const qty = nonNegNum(item.qty ?? item.quantity, 0);
    const modeLabel = item.mode === 'caja' ? 'caja' : 'unidad';
    const name = String(item.productName || item.name || 'Producto').trim();
    const lineTotal = formatUsd(nonNegNum(item.lineTotalUsd ?? item.subtotalUsd, 0));
    lines.push(`${qty} x ${modeLabel} ${name} - ${lineTotal}`);
  }

  lines.push(divider);
  lines.push(`Subtotal: ${formatUsd(nonNegNum(sale.subtotalUsd, sale.totalUsd))}`);
  if (nonNegNum(sale.discountUsd, 0) > 0) {
    lines.push(`Descuento: -${formatUsd(nonNegNum(sale.discountUsd, 0))}`);
  }
  lines.push(`Total USD: ${formatUsd(nonNegNum(sale.totalUsd, 0))}`);

  const rate = posNum(
    sale.rateApplied ?? sale.rate ?? sale.rateUsed,
    posNum(activeRate, cfg.rateBcv),
  );
  lines.push(
    `Tasa aplicada (${sale.rateMode === 'paralelo' ? 'Paralelo' : 'BCV'}): ${formatBs(rate)} / USD`,
  );
  lines.push(`Total Bs: ${formatBs(nonNegNum(sale.totalBs, sale.totalUsd * rate))}`);

  const methodKey = String(sale.paymentMethod || '').toLowerCase().trim();
  const pmAccountLabel = String(sale.pagoMovilAccountLabel || '').trim();
  let methodText = formatPaymentMethodLabel(sale.paymentMethod);
  if (methodKey === 'pago_movil' && pmAccountLabel) {
    methodText = `Pago Movil (${pmAccountLabel})`;
  }
  const refText = sale.paymentRef || sale.reference || '';
  if (refText) methodText += ` (Ref: ${refText})`;
  lines.push(`Metodo de pago: ${methodText}`);

  if (Array.isArray(sale.paymentSplits) && sale.paymentSplits.length > 0) {
    const splitParts = sale.paymentSplits
      .filter((sp) => nonNegNum(sp?.amountUsd, 0) > 0)
      .map((sp) => {
        const label = formatPaymentMethodLabel(sp.method);
        const accSuffix = sp.accountLabel ? ` (${String(sp.accountLabel).trim()})` : '';
        return `${label}${accSuffix}: ${formatUsd(nonNegNum(sp.amountUsd, 0))}${
          sp.ref ? ` Ref ${sp.ref}` : ''
        }`;
      });
    if (splitParts.length > 0) {
      lines.push(`Detalle de pago: ${splitParts.join(' | ')}`);
    }
  }

  if (nonNegNum(sale.changeUsd, 0) > 0) {
    const chUsd = nonNegNum(sale.changeUsd, 0);
    const chBs = nonNegNum(sale.changeBs, safeRound2(chUsd * rate));
    lines.push(`Vuelto: ${formatUsd(chUsd)} (${formatBs(chBs)})`);
  }

  const dueUsd = nonNegNum(sale.balanceDueUsd ?? sale.balanceUsd, 0);
  if (sale.paymentMethod === 'fiado' || dueUsd > 0.009) {
    lines.push(divider);
    lines.push(`Abonado: ${formatUsd(nonNegNum(sale.paidUsd, 0))}`);
    lines.push(
      `Saldo pendiente: ${formatUsd(dueUsd)} (${formatBs(safeRound2(dueUsd * rate))})`,
    );
  }

  const noteText = sale.notes || sale.note || '';
  if (noteText) {
    lines.push(`Nota: ${noteText}`);
  }

  const showPagoMovil =
    methodKey === 'pago_movil' ||
    methodKey === 'mixto' ||
    methodKey === 'fiado' ||
    dueUsd > 0.009;
  const pagoMovilLines = showPagoMovil ? formatPagoMovilLines(cfg) : [];
  if (pagoMovilLines.length > 0) {
    lines.push(divider);
    lines.push(...pagoMovilLines);
  }

  lines.push(divider);
  lines.push(
    String(cfg.whatsappFooter || cfg.receiptFooter || 'Gracias por su compra.').trim(),
  );
  return lines.join('\n');
}

export function buildDebtReminderTextFromData(
  customerDebt,
  settings = DEFAULT_SETTINGS,
  activeRate,
) {
  if (!customerDebt) return '';
  const cfg = normalizeSettings(settings);
  const businessName = String(cfg.businessName || 'Bodeguita Rosita').trim();
  const customerName = String(customerDebt.customerName || 'estimado cliente').trim();
  const salesList = Array.isArray(customerDebt.sales)
    ? customerDebt.sales
    : customerDebt.folio
      ? [customerDebt]
      : [];

  const rate = posNum(activeRate, posNum(cfg.rateBcv, DEFAULT_SETTINGS.rateBcv));
  let totalDueUsd = 0;

  const invoiceLines = salesList.map((s) => {
    const due = safeRound2(nonNegNum(s?.balanceDueUsd ?? s?.balanceUsd, 0));
    totalDueUsd = safeRound2(totalDueUsd + due);
    const dueBs = safeRound2(due * rate);
    const folio = s?.folio || s?.id || 'Nota';
    const fecha = formatDateShort(s?.createdAt);
    return `- ${folio} (${fecha}): pendiente ${formatUsd(due)} (${formatBs(dueBs)})`;
  });

  if (invoiceLines.length === 0) {
    totalDueUsd = safeRound2(nonNegNum(customerDebt.totalDueUsd, 0));
  }
  const totalDueBs = safeRound2(totalDueUsd * rate);

  const lines = [
    `Estimado/a ${customerName}, le saludamos cordialmente de ${businessName}.`,
    '',
    'Le compartimos el detalle de su saldo pendiente a la fecha:',
    ...(invoiceLines.length > 0
      ? invoiceLines
      : [`- Saldo acumulado: ${formatUsd(totalDueUsd)} (${formatBs(totalDueBs)})`]),
    '',
    `Total pendiente: ${formatUsd(totalDueUsd)}`,
    `Equivalente al dia (tasa ${formatBs(rate)}): ${formatBs(totalDueBs)}`,
  ];

  const pagoMovilLines = formatPagoMovilLines(cfg);
  if (pagoMovilLines.length > 0) {
    lines.push('');
    lines.push(...pagoMovilLines);
  }

  lines.push('');
  lines.push('Quedamos atentos para coordinar su pago. Muchas gracias.');

  if (cfg.phone) {
    lines.push(`Contacto: ${cfg.phone}`);
  }

  return lines.join('\n');
}

function useDatasetSync({
  name,
  value,
  hasCloudAccess,
  connected,
  online,
  hydratedRef,
  lastRemoteJsonRef,
  isApplyingRemoteRef,
  pendingSyncRef,
  markDirty,
  clearDirty,
  syncingSetRef,
  errorSetRef,
  recomputeSyncStatus,
  setLastSyncedAt,
}) {
  const timerRef = useRef(null);

  useEffect(() => {
    if (!hasCloudAccess || !connected || !hydratedRef.current[name]) return undefined;

    if (isApplyingRemoteRef.current[name]) {
      isApplyingRemoteRef.current[name] = false;
      return undefined;
    }

    const json = JSON.stringify(value);
    const isDirty = Boolean(pendingSyncRef.current?.dirty?.[name]);

    if (json === lastRemoteJsonRef.current[name] && !isDirty) {
      return undefined;
    }

    if (!online) {
      markDirty(name);
      recomputeSyncStatus();
      return undefined;
    }

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      syncingSetRef.current.add(name);
      errorSetRef.current.delete(name);
      recomputeSyncStatus();

      try {
        await saveDataset(ORG_ID, name, value);
        lastRemoteJsonRef.current[name] = json;
        clearDirty(name);
        syncingSetRef.current.delete(name);
        setLastSyncedAt(new Date().toISOString());
        recomputeSyncStatus();
      } catch {
        syncingSetRef.current.delete(name);
        errorSetRef.current.add(name);
        markDirty(name);
        recomputeSyncStatus();
      }
    }, 350);

    return () => clearTimeout(timerRef.current);
  }, [
    name,
    value,
    hasCloudAccess,
    connected,
    online,
    hydratedRef,
    lastRemoteJsonRef,
    isApplyingRemoteRef,
    pendingSyncRef,
    markDirty,
    clearDirty,
    syncingSetRef,
    errorSetRef,
    recomputeSyncStatus,
    setLastSyncedAt,
  ]);
}

export function StoreProvider({ children }) {
  // ---- Estado de datasets con cache local inmediata ----
  const [products, setProductsState] = useState(() => {
    const stored = readLocal(LS_KEYS.products, null);
    if (Array.isArray(stored)) return stored;
    const seeded = cloneInitialCatalog();
    writeLocal(LS_KEYS.products, seeded);
    return seeded;
  });
  const [sales, setSalesState] = useState(() => {
    const stored = readLocal(LS_KEYS.sales, []);
    return Array.isArray(stored) ? stored : [];
  });
  const [customers, setCustomersState] = useState(() => {
    const stored = readLocal(LS_KEYS.customers, []);
    return Array.isArray(stored) ? stored : [];
  });
  const [expenses, setExpensesState] = useState(() => {
    const stored = readLocal(LS_KEYS.expenses, []);
    return Array.isArray(stored) ? stored : [];
  });
  const [movements, setMovementsState] = useState(() => {
    const stored = readLocal(LS_KEYS.movements, []);
    return Array.isArray(stored) ? stored : [];
  });
  const [settings, setSettingsState] = useState(() => {
    const stored = readLocal(LS_KEYS.settings, null);
    return normalizeSettings(stored);
  });

  const [pendingSync, setPendingSyncState] = useState(() =>
    normalizePendingState(readLocal(LS_KEYS.pendingSync, EMPTY_PENDING)),
  );
  const [demoSession, setDemoSessionState] = useState(() => readLocal(LS_KEYS.demo, null));

  // Refs sincronizados para lecturas atomicas sin cierres obsoletos
  const productsRef = useRef(products);
  const salesRef = useRef(sales);
  const customersRef = useRef(customers);
  const expensesRef = useRef(expenses);
  const movementsRef = useRef(movements);
  const settingsRef = useRef(settings);
  const pendingSyncRef = useRef(pendingSync);

  productsRef.current = products;
  salesRef.current = sales;
  customersRef.current = customers;
  expensesRef.current = expenses;
  movementsRef.current = movements;
  settingsRef.current = settings;
  pendingSyncRef.current = pendingSync;

  // ---- Conectividad y Auth ----
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [pbAuth, setPbAuth] = useState(() => pbUser());
  const [serverRole, setServerRole] = useState(() => {
    const current = pbUser();
    return current?.email ? readCachedSessionRole(current.email) : null;
  });
  const [roleResolved, setRoleResolved] = useState(() => {
    const current = pbUser();
    if (!current?.email) return true;
    return current.email.toLowerCase().trim() === OWNER_EMAIL;
  });
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false);
  const [syncStatus, setSyncStatus] = useState(() => {
    const current = pbUser();
    if (!current) return 'local';
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    return 'local';
  });
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [loginAvailability, setLoginAvailability] = useState({
    password: true,
    google: true,
  });

  // Refs para control de sincronizacion y prevencion de bucles realtime
  const hydratedRef = useRef({});
  const lastRemoteJsonRef = useRef({});
  const isApplyingRemoteRef = useRef({});
  const syncingSetRef = useRef(new Set());
  const errorSetRef = useRef(new Set());
  const hydratingPromiseRef = useRef(null);
  const latestFetchedBcvRef = useRef(null);
  const lastSmartRefreshAtRef = useRef(0);

  const isDemo = Boolean(!pbAuth && demoSession);

  const user = useMemo(() => {
    if (pbAuth) {
      const email = String(pbAuth.email || '').toLowerCase();
      const name = pbAuth.name || pbAuth.email || 'Usuario';
      return {
        id: pbAuth.id,
        name,
        displayName: name,
        email,
        isDemo: false,
        pb: true,
      };
    }
    if (demoSession) {
      const name = demoSession.name || demoSession.displayName || 'Operador Demo';
      return {
        id: demoSession.id || 'demo_local',
        name,
        displayName: name,
        email: demoSession.email || 'demo@pirocontrol.local',
        isDemo: true,
        demo: true,
      };
    }
    return null;
  }, [pbAuth, demoSession]);

  const role = useMemo(() => {
    if (!user) return 'regular';
    if (isDemo) return normalizeRoleValue(demoSession?.role || 'admin', '');
    return normalizeRoleValue(serverRole, user.email);
  }, [user, isDemo, demoSession?.role, serverRole]);

  const hasCloudAccess = Boolean(
    pbAuth && (role === 'admin' || role === 'collaborator'),
  );

  // ---- Tasa activa ----
  const userTouchedRateModeRef = useRef(false);
  const [rateMode, setRateModeState] = useState(() =>
    settingsRef.current.defaultRateMode === 'paralelo' ? 'paralelo' : 'bcv',
  );

  const setRateMode = useCallback((nextMode) => {
    userTouchedRateModeRef.current = true;
    const clean =
      String(nextMode || '').toLowerCase().includes('par') ||
      String(nextMode || '').toLowerCase() === 'usdt'
        ? 'paralelo'
        : 'bcv';
    setRateModeState(clean);
  }, []);

  const activeRate = useMemo(() => {
    const bcv = posNum(settings.rateBcv, 940.77);
    const paralelo = posNum(settings.rateParalelo, 1076.04);
    return rateMode === 'paralelo' ? paralelo : bcv;
  }, [rateMode, settings.rateBcv, settings.rateParalelo]);

  // ---- Helpers de persistencia local ----
  const updatePendingState = useCallback((updater) => {
    const next = normalizePendingState(
      typeof updater === 'function' ? updater(pendingSyncRef.current) : updater,
    );
    pendingSyncRef.current = next;
    writeLocal(LS_KEYS.pendingSync, next);
    setPendingSyncState(next);
  }, []);

  const markDirty = useCallback(
    (datasetName, deletedId = null) => {
      if (!pbAuth) return;
      updatePendingState((prev) => {
        const nextDirty = { ...prev.dirty, [datasetName]: true };
        const nextDeleted = { ...prev.deleted };
        if (deletedId) {
          const currentDeleted = Array.isArray(nextDeleted[datasetName])
            ? nextDeleted[datasetName]
            : [];
          if (!currentDeleted.includes(deletedId)) {
            nextDeleted[datasetName] = [...currentDeleted, deletedId];
          }
        }
        return { dirty: nextDirty, deleted: nextDeleted };
      });
    },
    [pbAuth, updatePendingState],
  );

  const clearDirty = useCallback(
    (datasetName) => {
      updatePendingState((prev) => {
        if (!prev.dirty[datasetName] && !prev.deleted[datasetName]) return prev;
        const nextDirty = { ...prev.dirty };
        const nextDeleted = { ...prev.deleted };
        delete nextDirty[datasetName];
        delete nextDeleted[datasetName];
        return { dirty: nextDirty, deleted: nextDeleted };
      });
    },
    [updatePendingState],
  );

  const makeArrayCommitter = useCallback((lsKey, refObj, setStateFn) => {
    return (nextOrUpdater) => {
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(refObj.current) : nextOrUpdater;
      const arr = Array.isArray(next) ? next : [];
      refObj.current = arr;
      writeLocal(lsKey, arr);
      setStateFn(arr);
      return arr;
    };
  }, []);

  const commitProducts = useMemo(
    () => makeArrayCommitter(LS_KEYS.products, productsRef, setProductsState),
    [makeArrayCommitter],
  );
  const commitSales = useMemo(
    () => makeArrayCommitter(LS_KEYS.sales, salesRef, setSalesState),
    [makeArrayCommitter],
  );
  const commitCustomers = useMemo(
    () => makeArrayCommitter(LS_KEYS.customers, customersRef, setCustomersState),
    [makeArrayCommitter],
  );
  const commitExpenses = useMemo(
    () => makeArrayCommitter(LS_KEYS.expenses, expensesRef, setExpensesState),
    [makeArrayCommitter],
  );
  const commitMovements = useMemo(
    () => makeArrayCommitter(LS_KEYS.movements, movementsRef, setMovementsState),
    [makeArrayCommitter],
  );

  const commitSettings = useCallback((nextOrUpdater) => {
    const nextRaw =
      typeof nextOrUpdater === 'function' ? nextOrUpdater(settingsRef.current) : nextOrUpdater;
    const next = normalizeSettings(nextRaw);
    settingsRef.current = next;
    writeLocal(LS_KEYS.settings, next);
    setSettingsState(next);
    if (
      !userTouchedRateModeRef.current &&
      (next.defaultRateMode === 'bcv' || next.defaultRateMode === 'paralelo')
    ) {
      setRateModeState(next.defaultRateMode);
    }
    return next;
  }, []);

  const datasetCommittersRef = useRef({});
  datasetCommittersRef.current = {
    products: commitProducts,
    sales: commitSales,
    customers: commitCustomers,
    expenses: commitExpenses,
    movements: commitMovements,
    settings: commitSettings,
  };

  const getLocalDatasetValue = useCallback((name) => {
    switch (name) {
      case 'products':
        return productsRef.current;
      case 'sales':
        return salesRef.current;
      case 'customers':
        return customersRef.current;
      case 'expenses':
        return expensesRef.current;
      case 'movements':
        return movementsRef.current;
      case 'settings':
        return settingsRef.current;
      default:
        return null;
    }
  }, []);

  const recomputeSyncStatus = useCallback(() => {
    if (isDemo || !pbAuth || !hasCloudAccess) {
      setSyncStatus('local');
      return;
    }
    if (!online) {
      setSyncStatus('offline');
      return;
    }
    if (syncingSetRef.current.size > 0) {
      setSyncStatus('syncing');
      return;
    }
    if (errorSetRef.current.size > 0) {
      setSyncStatus('error');
      return;
    }
    const hasPendingDirty = Object.keys(pendingSyncRef.current?.dirty || {}).length > 0;
    if (hasPendingDirty) {
      setSyncStatus('syncing');
      return;
    }
    setSyncStatus('synced');
  }, [isDemo, pbAuth, hasCloudAccess, online]);

  // ---- Listeners de red y authStore ----
  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!pb?.authStore?.onChange) return undefined;
    const unsub = pb.authStore.onChange(() => {
      setPbAuth(pbUser());
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  useEffect(() => {
    recomputeSyncStatus();
  }, [recomputeSyncStatus, online, hasCloudAccess, isDemo]);

  // ---- Disponibilidad de metodos de acceso sin bloquear render ----
  useEffect(() => {
    let alive = true;
    if (typeof getLoginAvailability !== 'function') {
      return () => {
        alive = false;
      };
    }

    Promise.resolve()
      .then(() => getLoginAvailability())
      .then((res) => {
        if (!alive || !res || typeof res !== 'object') return;
        setLoginAvailability((prev) => ({
          password: res.password !== undefined ? Boolean(res.password) : prev.password,
          google: res.google !== undefined ? Boolean(res.google) : prev.google,
        }));
      })
      .catch(() => {
        // Mantener valores iniciales ante fallo de red
      });

    return () => {
      alive = false;
    };
  }, []);

  // ---- Consultar rol del servidor cuando hay usuario PB ----
  useEffect(() => {
    let alive = true;
    const email = String(pbAuth?.email || '').toLowerCase().trim();

    if (!pbAuth || !email) {
      setServerRole(null);
      setRoleResolved(true);
      return () => {
        alive = false;
      };
    }

    if (email === OWNER_EMAIL) {
      setServerRole('admin');
      setRoleResolved(true);
      writeCachedSessionRole(email, 'admin');
      return () => {
        alive = false;
      };
    }

    if (!online) {
      const cached = readCachedSessionRole(email);
      if (cached) setServerRole(cached);
      setRoleResolved(true);
      return () => {
        alive = false;
      };
    }

    setRoleResolved(false);
    fetchRole(email)
      .then((r) => {
        if (!alive) return;
        const normalized = normalizeRoleValue(r, email);
        setServerRole(normalized);
        writeCachedSessionRole(email, normalized);
      })
      .catch(() => {
        if (!alive) return;
        const cached = readCachedSessionRole(email);
        if (cached) setServerRole(cached);
      })
      .finally(() => {
        if (alive) setRoleResolved(true);
      });

    return () => {
      alive = false;
    };
  }, [pbAuth, online]);

  // ---- Hidratacion desde PocketBase + siembra inicial + suscripcion realtime ----
  const resetCloudRefs = useCallback(() => {
    hydratedRef.current = {};
    lastRemoteJsonRef.current = {};
    isApplyingRemoteRef.current = {};
    syncingSetRef.current.clear();
    errorSetRef.current.clear();
    setConnected(false);
  }, []);

  const hydrateFromCloud = useCallback(async () => {
    if (!hasCloudAccess) return false;
    if (!online) {
      setSyncStatus('offline');
      return false;
    }

    if (hydratingPromiseRef.current) {
      return hydratingPromiseRef.current;
    }

    const run = (async () => {
      setLoading(true);
      setSyncStatus('syncing');
      let anyError = false;

      try {
        lastSmartRefreshAtRef.current = Date.now();
        const reachable = await pingPB();
        if (!reachable) {
          setSyncStatus('offline');
          return false;
        }

        for (const name of DATASETS) {
          try {
            const serverVal = await loadDataset(ORG_ID, name);
            const isDirty = Boolean(pendingSyncRef.current?.dirty?.[name]);
            const deletedIds = pendingSyncRef.current?.deleted?.[name] || [];
            const commit = datasetCommittersRef.current[name];

            if (isDirty) {
              const localVal = getLocalDatasetValue(name);
              const merged = mergePendingDataset(name, localVal, serverVal, deletedIds);
              await saveDataset(ORG_ID, name, merged);
              const mergedJson = JSON.stringify(merged);
              lastRemoteJsonRef.current[name] = mergedJson;
              isApplyingRemoteRef.current[name] = true;
              commit(merged);
              clearDirty(name);
            } else if (serverVal !== undefined && serverVal !== null) {
              let nextVal = serverVal;
              if (name === 'settings') {
                nextVal = normalizeSettings(serverVal);
                const freshBcv = latestFetchedBcvRef.current;
                if (
                  freshBcv &&
                  freshBcv.rate > 0 &&
                  freshBcv.rate !== num(nextVal.rateBcv, 0)
                ) {
                  nextVal = normalizeSettings({
                    ...nextVal,
                    rateBcv: freshBcv.rate,
                    rateUpdatedAt: freshBcv.updatedAt,
                  });
                  await saveDataset(ORG_ID, 'settings', nextVal);
                }
              }
              const nextJson = JSON.stringify(nextVal);
              lastRemoteJsonRef.current[name] = nextJson;
              isApplyingRemoteRef.current[name] = true;
              commit(nextVal);
            } else {
              // No existe en PocketBase todavia -> inicializar
              let seedVal;
              if (name === 'products') {
                seedVal = cloneInitialCatalog();
              } else if (name === 'settings') {
                const freshBcv = latestFetchedBcvRef.current;
                seedVal = normalizeSettings(
                  freshBcv && freshBcv.rate > 0
                    ? { rateBcv: freshBcv.rate, rateUpdatedAt: freshBcv.updatedAt }
                    : {},
                );
              } else {
                seedVal = [];
              }
              await saveDataset(ORG_ID, name, seedVal);
              lastRemoteJsonRef.current[name] = JSON.stringify(seedVal);
              isApplyingRemoteRef.current[name] = true;
              commit(seedVal);
            }

            hydratedRef.current[name] = true;
            errorSetRef.current.delete(name);
          } catch {
            anyError = true;
            errorSetRef.current.add(name);
          }
        }

        if (!anyError) {
          setConnected(true);
          setLastSyncedAt(new Date().toISOString());
          setSyncStatus('synced');
          return true;
        }
        setConnected(true);
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        return false;
      } catch {
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        return false;
      } finally {
        setLoading(false);
        hydratingPromiseRef.current = null;
      }
    })();

    hydratingPromiseRef.current = run;
    return run;
  }, [hasCloudAccess, online, getLocalDatasetValue, clearDirty]);

  useEffect(() => {
    if (!pbAuth || !roleResolved || !hasCloudAccess) {
      if (!pbAuth) resetCloudRefs();
      return undefined;
    }

    if (!online) {
      setSyncStatus('offline');
      return undefined;
    }

    let alive = true;
    let unsubHandle = null;

    (async () => {
      await hydrateFromCloud();
      if (!alive) return;

      try {
        unsubHandle = subscribeDatasets(ORG_ID, (name, data) => {
          if (!alive || !DATASETS.includes(name)) return;
          const commit = datasetCommittersRef.current[name];
          if (!commit) return;

          const incomingNormalized =
            name === 'settings' ? normalizeSettings(data) : data;

          const incomingJson = JSON.stringify(incomingNormalized);
          if (incomingJson === lastRemoteJsonRef.current[name]) {
            return;
          }

          if (pendingSyncRef.current?.dirty?.[name]) {
            const localVal = getLocalDatasetValue(name);
            const deletedIds = pendingSyncRef.current?.deleted?.[name] || [];
            const merged = mergePendingDataset(
              name,
              localVal,
              incomingNormalized,
              deletedIds,
            );
            isApplyingRemoteRef.current[name] = true;
            commit(merged);
            return;
          }

          lastRemoteJsonRef.current[name] = incomingJson;
          isApplyingRemoteRef.current[name] = true;
          commit(incomingNormalized);
          setLastSyncedAt(new Date().toISOString());
        });
      } catch {
        // Realtime no disponible; se mantiene sincronizacion por guardado
      }
    })();

    return () => {
      alive = false;
      if (typeof unsubHandle === 'function') {
        try {
          unsubHandle();
        } catch {
          // Ignorar error de desuscripcion
        }
      } else if (unsubHandle && typeof unsubHandle.then === 'function') {
        unsubHandle
          .then((fn) => {
            if (typeof fn === 'function') fn();
          })
          .catch(() => {});
      }
    };
  }, [
    pbAuth,
    roleResolved,
    hasCloudAccess,
    online,
    hydrateFromCloud,
    getLocalDatasetValue,
    resetCloudRefs,
  ]);

  // Sincronizacion reactiva de los 6 datasets hacia PocketBase
  const syncCommon = {
    hasCloudAccess,
    connected,
    online,
    hydratedRef,
    lastRemoteJsonRef,
    isApplyingRemoteRef,
    pendingSyncRef,
    markDirty,
    clearDirty,
    syncingSetRef,
    errorSetRef,
    recomputeSyncStatus,
    setLastSyncedAt,
  };

  useDatasetSync({ name: 'products', value: products, ...syncCommon });
  useDatasetSync({ name: 'sales', value: sales, ...syncCommon });
  useDatasetSync({ name: 'customers', value: customers, ...syncCommon });
  useDatasetSync({ name: 'expenses', value: expenses, ...syncCommon });
  useDatasetSync({ name: 'movements', value: movements, ...syncCommon });
  useDatasetSync({ name: 'settings', value: settings, ...syncCommon });

  // ---- Actualizacion automatica de tasa BCV/Paralelo y refresco inteligente ----
  const syncRatesInBackground = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
    const [bcvRes, parRes] = await Promise.allSettled([
      fetchBcvRate(),
      fetchParaleloRef(),
    ]);

    const patch = {};
    if (bcvRes.status === 'fulfilled') {
      const rate = extractRateValue(bcvRes.value);
      if (rate > 0) {
        const updatedAt = extractRateDate(bcvRes.value);
        latestFetchedBcvRef.current = { rate, updatedAt };
        if (rate !== num(settingsRef.current.rateBcv, 0) || !settingsRef.current.rateUpdatedAt) {
          patch.rateBcv = rate;
          patch.rateUpdatedAt = updatedAt;
        }
      }
    }
    if (parRes.status === 'fulfilled' && parRes.value) {
      const parRate = extractRateValue(parRes.value);
      if (parRate > 0 && parRate !== num(settingsRef.current.rateParalelo, 0)) {
        patch.rateParalelo = safeRound2(parRate);
      }
    }
    if (Object.keys(patch).length > 0) {
      commitSettings((prev) => ({ ...prev, ...patch }));
    }
    return true;
  }, [commitSettings]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return undefined;
    }
    lastSmartRefreshAtRef.current = Date.now();
    syncRatesInBackground().catch(() => {});
    return undefined;
  }, [syncRatesInBackground]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    const triggerSmartRefresh = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const now = Date.now();
      if (now - lastSmartRefreshAtRef.current < 45000) return;
      lastSmartRefreshAtRef.current = now;

      if (!isDemo && hasCloudAccess) {
        hydrateFromCloud().catch(() => {});
      }
      syncRatesInBackground().catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSmartRefresh();
      }
    };

    const handleOnlineRefresh = () => {
      triggerSmartRefresh();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnlineRefresh);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnlineRefresh);
    };
  }, [isDemo, hasCloudAccess, hydrateFromCloud, syncRatesInBackground]);

  // ---- Acciones de Auth ----
  const loginPassword = useCallback(
    async (email, password) => {
      setLoading(true);
      try {
        const rec = await pbLoginPassword(email, password);
        writeLocal(LS_KEYS.demo, null);
        setDemoSessionState(null);
        resetCloudRefs();
        setPbAuth(rec || pbUser());
        return rec;
      } finally {
        setLoading(false);
      }
    },
    [resetCloudRefs],
  );

  const register = useCallback(
    async (name, email, password) => {
      setLoading(true);
      try {
        const rec = await pbRegisterUser(name, email, password);
        writeLocal(LS_KEYS.demo, null);
        setDemoSessionState(null);
        resetCloudRefs();
        setPbAuth(rec || pbUser());
        return rec;
      } finally {
        setLoading(false);
      }
    },
    [resetCloudRefs],
  );

  const loginGoogle = useCallback(async () => {
    setLoading(true);
    try {
      const rec = await pbLoginGoogle();
      writeLocal(LS_KEYS.demo, null);
      setDemoSessionState(null);
      resetCloudRefs();
      setPbAuth(rec || pbUser());
      return rec;
    } finally {
      setLoading(false);
    }
  }, [resetCloudRefs]);

  const loginDemo = useCallback(
    (demoRole = 'admin') => {
      logoutPB();
      resetCloudRefs();
      setPbAuth(null);
      setServerRole(null);
      const session = {
        id: 'demo_local',
        name: 'Modo Demo Local',
        displayName: 'Modo Demo Local',
        email: 'demo@pirocontrol.local',
        role: typeof demoRole === 'string' ? demoRole : 'admin',
        startedAt: new Date().toISOString(),
      };
      writeLocal(LS_KEYS.demo, session);
      setDemoSessionState(session);
      setSyncStatus('local');
      return session;
    },
    [resetCloudRefs],
  );

  const logout = useCallback(() => {
    logoutPB();
    writeLocal(LS_KEYS.demo, null);
    setPbAuth(null);
    setDemoSessionState(null);
    setServerRole(null);
    setRoleResolved(true);
    resetCloudRefs();
    setSyncStatus('local');
  }, [resetCloudRefs]);

  const reloadFromCloud = useCallback(async () => {
    if (!hasCloudAccess) return false;
    return hydrateFromCloud();
  }, [hasCloudAccess, hydrateFromCloud]);

  const requestPasswordReset = useCallback(async (email) => {
    setLoading(true);
    try {
      return await pbRequestPasswordReset(email);
    } finally {
      setLoading(false);
    }
  }, []);

  const confirmPasswordReset = useCallback(async (token, password, passwordConfirm) => {
    setLoading(true);
    try {
      return await pbConfirmPasswordReset(token, password, passwordConfirm);
    } finally {
      setLoading(false);
    }
  }, []);

  const uploadProductMedia = useCallback(
    async (fileOrBlob, dataUrlFallback = '', productId = '') => {
      if (!fileOrBlob) return dataUrlFallback ?? '';
      if (isDemo || !pbAuth || !online) {
        return dataUrlFallback ?? '';
      }
      try {
        const uploadedUrl = await pbUploadProductMedia(fileOrBlob, productId);
        return uploadedUrl || (dataUrlFallback ?? '');
      } catch (err) {
        console.warn('uploadProductMedia fallback local:', err?.message || err);
        return dataUrlFallback ?? '';
      }
    },
    [isDemo, pbAuth, online],
  );

  // ---- Catalogo e Inventario ----
  const addProduct = useCallback(
    (prodData) => {
      const nowIso = new Date().toISOString();
      const stock = nonNegNum(prodData?.stockUnidades, 0);
      const unitsPerBox = Math.max(1, Math.floor(num(prodData?.unidadesPorCaja, 1)));
      const cleanName = String(prodData?.name || prodData?.nombre || 'Producto sin nombre').trim();
      const cleanCategory = String(
        prodData?.category || prodData?.categoria || CATEGORIES?.[0] || 'Otro',
      );
      const newProduct = {
        ...(prodData && typeof prodData === 'object' ? prodData : {}),
        id: prodData?.id || makeId('pir_'),
        name: cleanName,
        category: cleanCategory,
        unidadesPorCaja: unitsPerBox,
        stockUnidades: stock,
        stockMinimo: nonNegNum(
          prodData?.stockMinimo,
          Math.max(4, Math.min(12, Math.floor((stock || 10) / 3))),
        ),
        precioUnidadUsd: safeRound2(nonNegNum(prodData?.precioUnidadUsd, 0)),
        precioCajaUsd: safeRound2(nonNegNum(prodData?.precioCajaUsd, 0)),
        costoUnidadUsd: safeRound2(nonNegNum(prodData?.costoUnidadUsd, 0)),
        costoCajaUsd: safeRound2(nonNegNum(prodData?.costoCajaUsd, 0)),
        activo: prodData?.activo !== false,
        createdAt: prodData?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      commitProducts((prev) => [newProduct, ...prev]);

      if (stock > 0) {
        const entryMovement = {
          id: makeId('mov_'),
          productId: newProduct.id,
          productName: getProductName(newProduct),
          type: 'entrada',
          deltaUnits: stock,
          previousStock: 0,
          newStock: stock,
          reason: String(prodData?.initialReason || 'Alta inicial de producto'),
          userEmail: user?.email || '',
          userName: user?.name || '',
          createdAt: nowIso,
        };
        commitMovements((prev) => [entryMovement, ...prev]);
        if (pbAuth && (!online || !connected)) markDirty('movements');
      }

      if (pbAuth && (!online || !connected)) markDirty('products');
      return newProduct;
    },
    [commitProducts, commitMovements, user, pbAuth, online, connected, markDirty],
  );

  const updateProduct = useCallback(
    (id, patch) => {
      if (!id || !patch || typeof patch !== 'object') return null;
      const existing = productsRef.current.find((p) => p.id === id);
      if (!existing) return null;

      const nowIso = new Date().toISOString();
      const prevStock = nonNegNum(existing.stockUnidades, 0);
      const { _reason, ...cleanPatch } = patch;

      const nextUnitsPerBox =
        cleanPatch.unidadesPorCaja !== undefined
          ? Math.max(1, Math.floor(num(cleanPatch.unidadesPorCaja, 1)))
          : getUnitsPerBox(existing);

      const nextStock =
        cleanPatch.stockUnidades !== undefined
          ? nonNegNum(cleanPatch.stockUnidades, prevStock)
          : prevStock;

      const updated = {
        ...existing,
        ...cleanPatch,
        id: existing.id,
        name: String(
          cleanPatch.name || cleanPatch.nombre || existing.name || existing.nombre || 'Producto',
        ).trim(),
        category: String(
          cleanPatch.category ||
            cleanPatch.categoria ||
            existing.category ||
            existing.categoria ||
            'Otro',
        ),
        unidadesPorCaja: nextUnitsPerBox,
        stockUnidades: nextStock,
        updatedAt: nowIso,
      };

      commitProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));

      if (cleanPatch.stockUnidades !== undefined && nextStock !== prevStock) {
        const delta = nextStock - prevStock;
        const mov = {
          id: makeId('mov_'),
          productId: updated.id,
          productName: getProductName(updated),
          type: 'ajuste',
          deltaUnits: delta,
          previousStock: prevStock,
          newStock: nextStock,
          reason: String(_reason || 'Ajuste directo en ficha de producto'),
          userEmail: user?.email || '',
          userName: user?.name || '',
          createdAt: nowIso,
        };
        commitMovements((prev) => [mov, ...prev]);
        if (pbAuth && (!online || !connected)) markDirty('movements');
      }

      if (pbAuth && (!online || !connected)) markDirty('products');
      return updated;
    },
    [commitProducts, commitMovements, user, pbAuth, online, connected, markDirty],
  );

  const deleteProduct = useCallback(
    (id) => {
      if (!isDemo && pbAuth) {
        assertCanPerform(role, ACTIONS.INVENTORY_DELETE);
      }
      if (!id) return false;
      const existing = productsRef.current.find((p) => p.id === id);
      if (!existing) return false;

      // Elimina del catalogo activo; el historial de ventas conserva su snapshot propio
      commitProducts((prev) => prev.filter((p) => p.id !== id));
      if (pbAuth && (!online || !connected)) markDirty('products', id);
      return true;
    },
    [isDemo, pbAuth, role, commitProducts, online, connected, markDirty],
  );

  const adjustStock = useCallback(
    (productId, deltaUnits, typeOrReason, maybeReason) => {
      const prod = productsRef.current.find((p) => p.id === productId);
      if (!prod) return null;

      const delta = num(deltaUnits, 0);
      if (delta === 0) return prod;

      let moveType;
      let resolvedReason;
      if (maybeReason !== undefined) {
        moveType = typeOrReason || (delta >= 0 ? 'entrada' : 'salida');
        resolvedReason = maybeReason;
      } else if (
        typeof typeOrReason === 'string' &&
        !KNOWN_MOVEMENT_TYPES.has(typeOrReason.toLowerCase().trim())
      ) {
        moveType = delta >= 0 ? 'entrada' : 'salida';
        resolvedReason = typeOrReason;
      } else {
        moveType = typeOrReason || (delta >= 0 ? 'entrada' : 'salida');
        resolvedReason = '';
      }

      const prevStock = num(prod.stockUnidades, 0);
      const rawNext = prevStock + delta;
      // No baja de 0 salvo ajuste explicito
      const nextStock = moveType === 'ajuste' ? rawNext : Math.max(0, rawNext);
      const actualDelta = nextStock - prevStock;
      const nowIso = new Date().toISOString();

      const updated = {
        ...prod,
        stockUnidades: nextStock,
        updatedAt: nowIso,
      };

      commitProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));

      const mov = {
        id: makeId('mov_'),
        productId: prod.id,
        productName: getProductName(prod),
        type: moveType,
        deltaUnits: actualDelta,
        previousStock: prevStock,
        newStock: nextStock,
        reason: String(resolvedReason || '').trim(),
        userEmail: user?.email || '',
        userName: user?.name || '',
        createdAt: nowIso,
      };
      commitMovements((prev) => [mov, ...prev]);

      if (pbAuth && (!online || !connected)) {
        markDirty('products');
        markDirty('movements');
      }
      return updated;
    },
    [commitProducts, commitMovements, user, pbAuth, online, connected, markDirty],
  );

  const resetCatalogToSeed = useCallback(() => {
    const seeded = cloneInitialCatalog();
    commitProducts(seeded);
    if (pbAuth && (!online || !connected)) markDirty('products');
    return seeded;
  }, [commitProducts, pbAuth, online, connected, markDirty]);

  // ---- Clientes ----
  const addCustomer = useCallback(
    ({ name, phone = '', cedula = '', address = '', notes = '' } = {}) => {
      const cleanName = String(name || '').trim();
      const cleanPhone = String(phone || '').trim();
      if (!cleanName) return null;

      const targetName = normText(cleanName);
      const targetPhone = normPhone(cleanPhone);

      const existing = customersRef.current.find(
        (c) =>
          normText(c?.name) === targetName && normPhone(c?.phone) === targetPhone,
      );
      if (existing) return existing;

      const nowIso = new Date().toISOString();
      const created = {
        id: makeId('cus_'),
        name: cleanName,
        phone: cleanPhone,
        cedula: String(cedula || '').trim(),
        address: String(address || '').trim(),
        notes: String(notes || '').trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      commitCustomers((prev) => [created, ...prev]);
      if (pbAuth && (!online || !connected)) markDirty('customers');
      return created;
    },
    [commitCustomers, pbAuth, online, connected, markDirty],
  );

  const updateCustomer = useCallback(
    (id, patch) => {
      if (!id || !patch || typeof patch !== 'object') return null;
      const existing = customersRef.current.find((c) => c.id === id);
      if (!existing) return null;

      const updated = {
        ...existing,
        ...patch,
        id: existing.id,
        updatedAt: new Date().toISOString(),
      };
      commitCustomers((prev) => prev.map((c) => (c.id === id ? updated : c)));
      if (pbAuth && (!online || !connected)) markDirty('customers');
      return updated;
    },
    [commitCustomers, pbAuth, online, connected, markDirty],
  );

  // ---- Ventas / POS ----
  const findDuplicateProof = useCallback(
    ({ sha256Hash = '', reference = '', excludeSaleId = '' } = {}) => {
      const cleanSha = String(sha256Hash || '').trim().toLowerCase();
      const cleanRef = normalizeProofRef(reference);
      const hasSha = cleanSha.length > 0;
      const hasRef = cleanRef.length >= 4;

      if (!hasSha && !hasRef) {
        return { duplicateSha: false, duplicateRef: false, matchedFolio: '' };
      }

      let duplicateSha = false;
      let duplicateRef = false;
      let shaFolio = '';
      let refFolio = '';

      const list = Array.isArray(salesRef.current) ? salesRef.current : [];
      for (const s of list) {
        if (!s || s.status === 'anulada') continue;
        if (excludeSaleId && s.id === excludeSaleId) continue;

        const folioLabel = String(s.folio || s.id || '').trim();

        if (hasSha && !duplicateSha) {
          const saleSha = String(s.paymentProofHash || '').trim().toLowerCase();
          const paymentMatchedSha = Array.isArray(s.payments)
            ? s.payments.some(
                (p) => String(p?.proofHash || '').trim().toLowerCase() === cleanSha,
              )
            : false;
          if ((saleSha && saleSha === cleanSha) || paymentMatchedSha) {
            duplicateSha = true;
            shaFolio = folioLabel;
          }
        }

        if (hasRef && !duplicateRef) {
          const refCandidates = [s.paymentRef, s.reference];
          if (Array.isArray(s.paymentSplits)) {
            for (const sp of s.paymentSplits) {
              if (sp?.ref || sp?.reference) refCandidates.push(sp.ref ?? sp.reference);
            }
          }
          if (Array.isArray(s.payments)) {
            for (const p of s.payments) {
              if (p?.ref || p?.reference) refCandidates.push(p.ref ?? p.reference);
            }
          }

          const matchedRef = refCandidates.some((raw) => {
            const str = String(raw || '').trim();
            if (!str) return false;
            if (normalizeProofRef(str) === cleanRef) return true;
            if (str.includes('|') || str.includes(':')) {
              const segments = str.split('|');
              for (const seg of segments) {
                const part = seg.includes(':') ? seg.split(':').slice(1).join(':') : seg;
                const normSeg = normalizeProofRef(part);
                if (normSeg.length >= 4 && normSeg === cleanRef) return true;
              }
            }
            return false;
          });

          if (matchedRef) {
            duplicateRef = true;
            refFolio = folioLabel;
          }
        }

        if ((!hasSha || duplicateSha) && (!hasRef || duplicateRef)) {
          break;
        }
      }

      return {
        duplicateSha,
        duplicateRef,
        matchedFolio: shaFolio || refFolio || '',
      };
    },
    [],
  );

  const createSale = useCallback(
    (payload) => {
      const draft = computeSaleDraft(payload, {
        products: productsRef.current,
        sales: salesRef.current,
        customers: customersRef.current,
        settings: settingsRef.current,
        rateMode,
        user,
      });

      let finalSale = draft.sale;
      if (
        finalSale.paymentMethod === 'fiado' &&
        !finalSale.customerId &&
        finalSale.customerName
      ) {
        const createdOrFound = addCustomer({
          name: finalSale.customerName,
          phone: finalSale.customerPhone,
        });
        if (createdOrFound) {
          finalSale = {
            ...finalSale,
            customerId: createdOrFound.id,
            customerName: createdOrFound.name,
            customerPhone: createdOrFound.phone || finalSale.customerPhone,
          };
        }
      }

      // Deduccion atomica de inventario + registro de movimientos + venta
      commitProducts(draft.nextProducts);
      commitMovements((prev) => [...draft.movements, ...prev]);
      commitSales((prev) => [finalSale, ...prev]);

      if (pbAuth && (!online || !connected)) {
        markDirty('products');
        markDirty('movements');
        markDirty('sales');
      }

      return finalSale;
    },
    [
      rateMode,
      user,
      addCustomer,
      commitProducts,
      commitMovements,
      commitSales,
      pbAuth,
      online,
      connected,
      markDirty,
    ],
  );

  const cancelSale = useCallback(
    (saleId, reason = '') => {
      if (!isDemo && pbAuth) {
        assertCanPerform(role, ACTIONS.SALE_VOID);
      }
      if (!saleId) return null;
      const sale = salesRef.current.find((s) => s.id === saleId);
      const result = restoreStockFromVoid(sale, productsRef.current, { reason, user });
      if (!result) return null;

      if (result.restoredCount > 0) {
        commitProducts(result.nextProducts);
      }
      if (result.movements.length > 0) {
        commitMovements((prev) => [...result.movements, ...prev]);
      }
      commitSales((prev) => prev.map((s) => (s.id === saleId ? result.sale : s)));

      if (pbAuth && (!online || !connected)) {
        if (result.restoredCount > 0) markDirty('products');
        if (result.movements.length > 0) markDirty('movements');
        markDirty('sales');
      }

      return result.sale;
    },
    [
      isDemo,
      pbAuth,
      role,
      user,
      commitProducts,
      commitMovements,
      commitSales,
      online,
      connected,
      markDirty,
    ],
  );

  const registerDebtPayment = useCallback(
    (
      saleId,
      {
        amountUsd,
        method = 'efectivo_usd',
        ref = '',
        notes = '',
        accountId = '',
        accountLabel = '',
        proofHash = '',
        paymentProofHash = '',
        proofMeta = null,
        paymentProofMeta = null,
      } = {},
    ) => {
      if (!saleId) return null;
      const sale = salesRef.current.find((s) => s.id === saleId);
      const updatedSale = applyDebtPaymentDraft(
        sale,
        {
          amountUsd,
          method,
          ref,
          notes,
          accountId,
          accountLabel,
          proofHash,
          paymentProofHash,
          proofMeta,
          paymentProofMeta,
        },
        { settings: settingsRef.current, rateMode, user },
      );
      if (!updatedSale) return null;

      commitSales((prev) => prev.map((s) => (s.id === saleId ? updatedSale : s)));
      if (pbAuth && (!online || !connected)) markDirty('sales');
      return updatedSale;
    },
    [rateMode, user, commitSales, pbAuth, online, connected, markDirty],
  );

  // ---- Gastos ----
  const addExpense = useCallback(
    ({
      concept,
      category = 'Operativo',
      amountUsd,
      currencyEntered,
      amountBs,
      rateApplied,
      method = 'efectivo_usd',
      notes = '',
    } = {}) => {
      const rate = posNum(rateApplied, activeRate || 940.77);
      const rawUsd = nonNegNum(amountUsd, 0);
      const rawBs = nonNegNum(amountBs, 0);

      let currency = 'usd';
      if (
        String(currencyEntered || '').toLowerCase() === 'bs' ||
        String(currencyEntered || '').toLowerCase() === 'ves' ||
        (!currencyEntered && rawUsd <= 0 && rawBs > 0)
      ) {
        currency = 'bs';
      }

      let finalUsd = 0;
      let finalBs = 0;

      if (currency === 'bs') {
        finalBs = safeRound2(rawBs);
        finalUsd = rate > 0 ? safeRound2(finalBs / rate) : safeRound2(rawUsd);
      } else {
        finalUsd = safeRound2(rawUsd);
        finalBs = rawBs > 0 && !currencyEntered ? safeRound2(rawBs) : safeRound2(finalUsd * rate);
      }

      const nowIso = new Date().toISOString();
      const expense = {
        id: makeId('exp_'),
        concept: String(concept || '').trim() || 'Gasto operativo',
        category: String(category || 'Operativo').trim(),
        currencyEntered: currency,
        amountUsd: finalUsd,
        amountBs: finalBs,
        rateApplied: rate,
        method: String(method || 'efectivo_usd').trim(),
        notes: String(notes || '').trim(),
        userEmail: user?.email || '',
        createdAt: nowIso,
      };

      commitExpenses((prev) => [expense, ...prev]);
      if (pbAuth && (!online || !connected)) markDirty('expenses');
      return expense;
    },
    [activeRate, user, commitExpenses, pbAuth, online, connected, markDirty],
  );

  const deleteExpense = useCallback(
    (id) => {
      if (!isDemo && pbAuth) {
        assertCanPerform(role, ACTIONS.EXPENSE_DELETE);
      }
      if (!id) return false;
      const exists = expensesRef.current.some((e) => e.id === id);
      if (!exists) return false;
      commitExpenses((prev) => prev.filter((e) => e.id !== id));
      if (pbAuth && (!online || !connected)) markDirty('expenses', id);
      return true;
    },
    [isDemo, pbAuth, role, commitExpenses, online, connected, markDirty],
  );

  // ---- Configuracion, Tasas y Backup ----
  const updateSettings = useCallback(
    (patch) => {
      if (!patch || typeof patch !== 'object') return settingsRef.current;
      const updated = commitSettings((prev) => ({
        ...prev,
        ...patch,
      }));
      if (patch.defaultRateMode === 'bcv' || patch.defaultRateMode === 'paralelo') {
        setRateModeState(patch.defaultRateMode);
      }
      if (pbAuth && (!online || !connected)) markDirty('settings');
      return updated;
    },
    [commitSettings, pbAuth, online, connected, markDirty],
  );

  const refreshBcvRate = useCallback(async () => {
    const [bcvRes, parRes] = await Promise.allSettled([
      fetchBcvRate(),
      fetchParaleloRef(),
    ]);

    const nextBcv =
      bcvRes.status === 'fulfilled' ? extractRateValue(bcvRes.value) : 0;
    const nextPar =
      parRes.status === 'fulfilled' ? extractRateValue(parRes.value) : 0;
    const updatedAt =
      bcvRes.status === 'fulfilled' && nextBcv > 0
        ? extractRateDate(bcvRes.value)
        : new Date().toISOString();

    if (nextBcv > 0) {
      latestFetchedBcvRef.current = { rate: nextBcv, updatedAt };
    }

    const patch = {};
    if (nextBcv > 0) patch.rateBcv = nextBcv;
    if (nextPar > 0) patch.rateParalelo = nextPar;
    if (nextBcv > 0 || nextPar > 0) patch.rateUpdatedAt = updatedAt;

    if (Object.keys(patch).length > 0) {
      const updated = updateSettings(patch);
      return {
        rateBcv: updated.rateBcv,
        rateParalelo: updated.rateParalelo,
        rateUpdatedAt: updated.rateUpdatedAt,
      };
    }

    return {
      rateBcv: settingsRef.current.rateBcv,
      rateParalelo: settingsRef.current.rateParalelo,
      rateUpdatedAt: settingsRef.current.rateUpdatedAt,
    };
  }, [updateSettings]);

  const exportBackupJson = useCallback(
    () => ({
      version: 1,
      exportedAt: new Date().toISOString(),
      products: productsRef.current,
      sales: salesRef.current,
      customers: customersRef.current,
      expenses: expensesRef.current,
      movements: movementsRef.current,
      settings: settingsRef.current,
    }),
    [],
  );

  const importBackupJson = useCallback(
    (snapshot) => {
      if (!snapshot || typeof snapshot !== 'object') {
        throw new Error('El archivo de respaldo no tiene un formato JSON valido.');
      }

      const hasValidDataset =
        Array.isArray(snapshot.products) ||
        Array.isArray(snapshot.sales) ||
        Array.isArray(snapshot.customers) ||
        Array.isArray(snapshot.expenses) ||
        Array.isArray(snapshot.movements) ||
        (snapshot.settings && typeof snapshot.settings === 'object');

      if (!hasValidDataset) {
        throw new Error('El respaldo no contiene datos compatibles con Bodeguita Rosita.');
      }

      if (Array.isArray(snapshot.products)) commitProducts(snapshot.products);
      if (Array.isArray(snapshot.sales)) commitSales(snapshot.sales);
      if (Array.isArray(snapshot.customers)) commitCustomers(snapshot.customers);
      if (Array.isArray(snapshot.expenses)) commitExpenses(snapshot.expenses);
      if (Array.isArray(snapshot.movements)) commitMovements(snapshot.movements);
      if (snapshot.settings && typeof snapshot.settings === 'object') {
        commitSettings(normalizeSettings(snapshot.settings));
      }

      if (pbAuth && (!online || !connected)) {
        for (const name of DATASETS) markDirty(name);
      }

      return {
        ok: true,
        counts: {
          products: productsRef.current.length,
          sales: salesRef.current.length,
          customers: customersRef.current.length,
          expenses: expensesRef.current.length,
          movements: movementsRef.current.length,
        },
      };
    },
    [
      commitProducts,
      commitSales,
      commitCustomers,
      commitExpenses,
      commitMovements,
      commitSettings,
      pbAuth,
      online,
      connected,
      markDirty,
    ],
  );

  // ---- Wrappers seguros para gestion de roles en PocketBase ----
  const listRoles = useCallback(async () => {
    if (isDemo || !pbAuth || !online) return [];
    try {
      return await pbListRoles();
    } catch {
      return [];
    }
  }, [isDemo, pbAuth, online]);

  const listUsers = useCallback(async () => {
    if (isDemo || !pbAuth || !online) return [];
    try {
      return await pbListUsers();
    } catch {
      return [];
    }
  }, [isDemo, pbAuth, online]);

  const setRole = useCallback(
    async (email, nextRole) => {
      if (isDemo || !pbAuth) {
        throw new Error('Inicia sesion real en PocketBase para gestionar el equipo.');
      }
      if (role !== 'admin') {
        throw new Error('Solo un administrador puede asignar o cambiar roles.');
      }
      return pbSetRole(email, nextRole);
    },
    [isDemo, pbAuth, role],
  );

  const removeRole = useCallback(
    async (email) => {
      if (isDemo || !pbAuth) {
        throw new Error('Inicia sesion real en PocketBase para gestionar el equipo.');
      }
      if (role !== 'admin') {
        throw new Error('Solo un administrador puede revocar roles.');
      }
      return pbRemoveRole(email);
    },
    [isDemo, pbAuth, role],
  );

  // ---- Helpers de negocio ----
  const openDebtsByCustomer = useMemo(() => {
    const cusById = new Map(customers.map((c) => [c.id, c]));
    const groups = new Map();

    for (const sale of sales) {
      if (!sale || sale.status !== 'fiado_pendiente') continue;
      const dueUsd = safeRound2(nonNegNum(sale.balanceDueUsd ?? sale.balanceUsd, 0));
      if (dueUsd <= 0.009) continue;

      const linkedCus = sale.customerId ? cusById.get(sale.customerId) : null;
      const customerName =
        String(linkedCus?.name || sale.customerName || 'Cliente sin nombre').trim();
      const customerPhone = String(linkedCus?.phone || sale.customerPhone || '').trim();

      let customerKey;
      if (sale.customerId) {
        customerKey = `id:${sale.customerId}`;
      } else if (customerPhone) {
        customerKey = `phone:${normPhone(customerPhone)}`;
      } else {
        customerKey = `name:${normText(customerName)}`;
      }

      if (!groups.has(customerKey)) {
        groups.set(customerKey, {
          customerKey,
          customerId: sale.customerId || '',
          customerName,
          customerPhone,
          totalDueUsd: 0,
          totalDueBs: 0,
          sales: [],
        });
      }

      const grp = groups.get(customerKey);
      grp.totalDueUsd = safeRound2(grp.totalDueUsd + dueUsd);
      grp.totalDueBs = safeRound2(grp.totalDueUsd * activeRate);
      if (!grp.customerPhone && customerPhone) grp.customerPhone = customerPhone;
      grp.sales.push(sale);
    }

    return Array.from(groups.values()).sort((a, b) => b.totalDueUsd - a.totalDueUsd);
  }, [sales, customers, activeRate]);

  const buildReceiptText = useCallback(
    (sale) => buildReceiptTextFromData(sale, settingsRef.current, activeRate),
    [activeRate],
  );

  const buildDebtReminderText = useCallback(
    (customerDebt) =>
      buildDebtReminderTextFromData(customerDebt, settingsRef.current, activeRate),
    [activeRate],
  );

  const value = useMemo(
    () => ({
      // Auth & Sync
      user,
      isDemo,
      role,
      roleResolved,
      online,
      syncStatus,
      lastSyncedAt,
      loading,
      loginAvailability,
      loginPassword,
      register,
      loginGoogle,
      loginDemo,
      logout,
      requestPasswordReset,
      confirmPasswordReset,
      reloadFromCloud,
      // Estado
      products,
      sales,
      customers,
      expenses,
      movements,
      settings,
      activeRate,
      rateMode,
      setRateMode,
      categories: CATEGORIES,
      // Catalogo e Inventario
      addProduct,
      updateProduct,
      deleteProduct,
      adjustStock,
      resetCatalogToSeed,
      uploadProductMedia,
      // Clientes
      addCustomer,
      updateCustomer,
      // Ventas / POS
      findDuplicateProof,
      createSale,
      cancelSale,
      registerDebtPayment,
      // Gastos
      addExpense,
      deleteExpense,
      // Configuracion, Roles y Backup
      updateSettings,
      refreshBcvRate,
      exportBackupJson,
      importBackupJson,
      listRoles,
      listUsers,
      setRole,
      removeRole,
      // Helpers de negocio
      openDebtsByCustomer,
      buildReceiptText,
      buildDebtReminderText,
    }),
    [
      user,
      isDemo,
      role,
      roleResolved,
      online,
      syncStatus,
      lastSyncedAt,
      loading,
      loginAvailability,
      loginPassword,
      register,
      loginGoogle,
      loginDemo,
      logout,
      requestPasswordReset,
      confirmPasswordReset,
      reloadFromCloud,
      products,
      sales,
      customers,
      expenses,
      movements,
      settings,
      activeRate,
      rateMode,
      setRateMode,
      addProduct,
      updateProduct,
      deleteProduct,
      adjustStock,
      resetCatalogToSeed,
      uploadProductMedia,
      addCustomer,
      updateCustomer,
      findDuplicateProof,
      createSale,
      cancelSale,
      registerDebtPayment,
      addExpense,
      deleteExpense,
      updateSettings,
      refreshBcvRate,
      exportBackupJson,
      importBackupJson,
      listRoles,
      listUsers,
      setRole,
      removeRole,
      openDebtsByCustomer,
      buildReceiptText,
      buildDebtReminderText,
    ],
  );

  return createElement(StoreContext.Provider, { value }, children);
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore debe utilizarse dentro de un StoreProvider.');
  }
  return ctx;
}
