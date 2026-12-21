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
import { abonoTotals } from '../lib/abono.js';
import { comboTotals } from '../lib/combos.js';
import { buildCashClosing } from '../lib/cashClosing.js';
import { can, ACTIONS } from '../lib/permissions.js';
import {
  fetchUnifiedRates,
  round2,
  formatUsd,
  formatBs,
  formatCaracasDateTime,
} from '../lib/rates.js';

const StoreContext = createContext(null);

const OWNER_EMAIL = 'cesaroquendo10@gmail.com';
const DATASETS = [
  'products',
  'sales',
  'customers',
  'expenses',
  'movements',
  'closings',
  'settings',
];

const LS_KEYS = {
  products: 'piro_v1_products',
  sales: 'piro_v1_sales',
  customers: 'piro_v1_customers',
  expenses: 'piro_v1_expenses',
  movements: 'piro_v1_movements',
  closings: 'piro_v1_closings',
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
  rateBcv: 947.4028,
  rateParalelo: 1097.76,
  rateEur: 0,
  defaultRateMode: 'bcv',
  rateUpdatedAt: '',
  rateSource: '',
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
    rateEur: posNum(merged.rateEur, DEFAULT_SETTINGS.rateEur),
    defaultRateMode: merged.defaultRateMode === 'paralelo' ? 'paralelo' : 'bcv',
    rateUpdatedAt: String(merged.rateUpdatedAt || '').trim(),
    rateSource: String(merged.rateSource || '').trim(),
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
      ...(raw.dirty.products && typeof raw.productBase === 'string' ? { productBase: raw.productBase } : {}),
      ...(raw.dirty.products && typeof raw.productAttempt === 'string' ? { productAttempt: raw.productAttempt } : {}),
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

function parseIsoMs(val) {
  if (!val) return 0;
  const t = Date.parse(String(val));
  return Number.isFinite(t) ? t : 0;
}

export function normalizeComboItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const out = [];
  for (const it of rawItems) {
    if (!it || typeof it !== 'object') continue;
    const productId = String(it.productId || it.id || '').trim();
    if (!productId) continue;
    const qty = Number(it.qty ?? it.quantity);
    if (!Number.isSafeInteger(qty) || qty < 1) {
      throw new Error('Cada componente necesita una cantidad entera positiva.');
    }
    const name = String(it.name || it.productName || it.nombre || '').trim();
    out.push({ productId, name, qty });
  }
  return out;
}

function validateCombo(product, byId) {
  const items = normalizeComboItems(product.comboItems);
  if (!items.length || items.length !== product.comboItems.length) {
    throw new Error('Agrega al menos un componente válido al combo.');
  }
  const seen = new Set();
  return items.map(({ productId, qty }) => {
    const component = byId.get(productId);
    if (!component || component.isCombo || component.activo === false || productId === product.id) {
      throw new Error('El combo contiene un producto no disponible.');
    }
    if (seen.has(productId)) throw new Error('Agrupa las cantidades del componente repetido.');
    seen.add(productId);
    return { productId, qty, name: getProductName(component) };
  });
}

function ensureNotComponent(id, products) {
  const parent = products.find((p) => p.isCombo && p.comboItems?.some((c) => c.productId === id));
  if (parent) throw new Error('Primero retira este producto del combo ' + getProductName(parent) + '.');
}

// Conservar las últimas operaciones de cada producto permite reconocer una escritura
// confirmada por PocketBase aunque se corte la red antes de recibir su respuesta.
function stockHistory(product, additions) {
  const previous = Array.isArray(product.stockOperations) ? product.stockOperations : [];
  const operations = [...new Set([...previous, ...additions])].slice(-32);
  return operations.length ? { stockOperations: operations } : {};
}

function mergeNamedRecordsById(listA = [], listB = []) {
  const map = new Map();
  const order = [];

  const ingest = (entry) => {
    if (!entry || typeof entry !== 'object') return;
    const key = entry.id
      ? String(entry.id)
      : `${entry.createdAt || ''}|${entry.amountUsd ?? entry.qty ?? ''}|${entry.method || entry.productId || ''}|${entry.ref || ''}`;
    if (!map.has(key)) {
      order.push(key);
      map.set(key, entry);
      return;
    }
    const prev = map.get(key);
    const prevTs = parseIsoMs(prev.updatedAt || prev.createdAt);
    const nextTs = parseIsoMs(entry.updatedAt || entry.createdAt);
    map.set(key, nextTs >= prevTs ? { ...prev, ...entry } : { ...entry, ...prev });
  };

  for (const item of Array.isArray(listA) ? listA : []) ingest(item);
  for (const item of Array.isArray(listB) ? listB : []) ingest(item);

  return order
    .map((k) => map.get(k))
    .sort((a, b) => parseIsoMs(a?.createdAt) - parseIsoMs(b?.createdAt));
}

function mergeSingleSale(localSale, serverSale) {
  if (!serverSale) return localSale;
  if (!localSale) return serverSale;

  const locAnulada = localSale.status === 'anulada';
  const srvAnulada = serverSale.status === 'anulada';
  if (locAnulada || srvAnulada) {
    if (locAnulada && srvAnulada) {
      const locVoidTs = parseIsoMs(
        localSale.updatedAt || localSale.cancelledAt || localSale.createdAt,
      );
      const srvVoidTs = parseIsoMs(
        serverSale.updatedAt || serverSale.cancelledAt || serverSale.createdAt,
      );
      return locVoidTs >= srvVoidTs
        ? { ...serverSale, ...localSale, status: 'anulada' }
        : { ...localSale, ...serverSale, status: 'anulada' };
    }
    return locAnulada ? localSale : serverSale;
  }

  const locTs = parseIsoMs(localSale.updatedAt || localSale.createdAt);
  const srvTs = parseIsoMs(serverSale.updatedAt || serverSale.createdAt);
  const primary = locTs >= srvTs ? localSale : serverSale;
  const secondary = locTs >= srvTs ? serverSale : localSale;

  const locPayments = Array.isArray(localSale.payments) ? localSale.payments : [];
  const srvPayments = Array.isArray(serverSale.payments) ? serverSale.payments : [];
  const mergedPayments = mergeNamedRecordsById(srvPayments, locPayments);

  const hasReturns =
    Array.isArray(localSale.returns) || Array.isArray(serverSale.returns);
  const mergedReturns = hasReturns
    ? mergeNamedRecordsById(serverSale.returns || [], localSale.returns || [])
    : undefined;

  const returnedSale = (secondary.returns?.length || 0) > (primary.returns?.length || 0)
    ? secondary : primary;
  const mergedBase = {
    ...secondary,
    ...primary,
    ...(returnedSale !== primary ? { ...returnedSale, updatedAt: primary.updatedAt } : {}),
    payments: mergedPayments,
    ...(hasReturns ? { returns: mergedReturns } : {}),
  };

  const isCreditSale =
    mergedBase.paymentMethod === 'fiado' ||
    mergedBase.status === 'fiado_pendiente' ||
    mergedBase.status === 'fiado_pagado';

  if (!isCreditSale) {
    return mergedBase;
  }

  const sumPayList = (arr) =>
    safeRound2(arr.reduce((acc, p) => acc + nonNegNum(p?.amountUsd, 0), 0));
  const locUnrecorded = safeRound2(
    Math.max(0, nonNegNum(localSale.paidUsd, 0) - sumPayList(locPayments)),
  );
  const srvUnrecorded = safeRound2(
    Math.max(0, nonNegNum(serverSale.paidUsd, 0) - sumPayList(srvPayments)),
  );
  const baseUnrecorded = Math.max(locUnrecorded, srvUnrecorded);

  const totalUsd = safeRound2(nonNegNum(mergedBase.totalUsd, 0));
  const sumMerged = sumPayList(mergedPayments);
  let paidUsd = safeRound2(Math.min(totalUsd, baseUnrecorded + sumMerged));
  let balanceDueUsd = safeRound2(Math.max(0, totalUsd - paidUsd));
  let status = 'fiado_pendiente';

  if (balanceDueUsd <= 0.009) {
    balanceDueUsd = 0;
    paidUsd = totalUsd;
    status = 'fiado_pagado';
  }

  return {
    ...mergedBase,
    paidUsd,
    balanceDueUsd,
    balanceUsd: balanceDueUsd,
    status,
  };
}

function deduplicateSalesFolios(salesList) {
  const byFolio = new Map();
  const usedFolios = new Set();

  for (const sale of salesList) {
    const rawFolio = String(sale?.folio || '').trim();
    if (!rawFolio) continue;
    const normKey = rawFolio.toUpperCase();
    if (!byFolio.has(normKey)) {
      byFolio.set(normKey, []);
    }
    byFolio.get(normKey).push(sale);
  }

  for (const [normKey, group] of byFolio.entries()) {
    if (group.length === 1) {
      usedFolios.add(normKey);
    }
  }

  const renamedById = new Map();
  for (const [normKey, group] of byFolio.entries()) {
    if (group.length <= 1) continue;

    const sorted = [...group].sort((a, b) => {
      const diff = parseIsoMs(a?.createdAt) - parseIsoMs(b?.createdAt);
      if (diff !== 0) return diff;
      return String(a?.id || '').localeCompare(String(b?.id || ''));
    });

    const keepFirst = sorted[0];
    const baseFolio = String(keepFirst?.folio || '').trim();
    usedFolios.add(normKey);

    let suffix = 2;
    for (let i = 1; i < sorted.length; i += 1) {
      const targetSale = sorted[i];
      let candidate = `${baseFolio}-${suffix}`;
      while (usedFolios.has(candidate.toUpperCase())) {
        suffix += 1;
        candidate = `${baseFolio}-${suffix}`;
      }
      usedFolios.add(candidate.toUpperCase());
      renamedById.set(targetSale.id, candidate);
      suffix += 1;
    }
  }

  if (renamedById.size === 0) return salesList;
  return salesList.map((s) =>
    s && renamedById.has(s.id) ? { ...s, folio: renamedById.get(s.id) } : s,
  );
}

export function mergeDatasetsSmart(
  name,
  localData,
  serverData,
  {
    deletedIds = [],
    localMovements = null,
    serverMovements = null,
    sentProducts = null,
    baseRemoteData = null,
  } = {},
) {
  if (serverData === undefined || serverData === null) return localData;

  if (name === 'settings') {
    const srvObj = serverData && typeof serverData === 'object' ? serverData : {};
    const locObj = localData && typeof localData === 'object' ? localData : {};
    if (baseRemoteData) {
      const base = normalizeSettings(baseRemoteData);
      const changes = Object.entries(locObj).filter(
        ([key, val]) => JSON.stringify(val) !== JSON.stringify(base[key]),
      );
      return normalizeSettings({ ...srvObj, ...Object.fromEntries(changes) });
    }
    const locTs = parseIsoMs(locObj.updatedAt);
    const srvTs = parseIsoMs(srvObj.updatedAt);

    let combined;
    if (locTs > 0 && srvTs > 0 && srvTs > locTs) {
      combined = { ...locObj, ...srvObj };
      if (
        (!Array.isArray(srvObj.pagoMovilAccounts) || srvObj.pagoMovilAccounts.length === 0) &&
        Array.isArray(locObj.pagoMovilAccounts) &&
        locObj.pagoMovilAccounts.length > 0
      ) {
        combined.pagoMovilAccounts = locObj.pagoMovilAccounts;
      }
    } else {
      combined = { ...srvObj, ...locObj };
      if (
        (!Array.isArray(locObj.pagoMovilAccounts) || locObj.pagoMovilAccounts.length === 0) &&
        Array.isArray(srvObj.pagoMovilAccounts) &&
        srvObj.pagoMovilAccounts.length > 0
      ) {
        combined.pagoMovilAccounts = srvObj.pagoMovilAccounts;
      }
    }
    return normalizeSettings(combined);
  }

  if (!Array.isArray(localData) && !Array.isArray(serverData)) {
    return localData;
  }

  const locList = Array.isArray(localData) ? localData : [];
  const srvList = Array.isArray(serverData) ? serverData : [];
  const deletedSet = new Set(Array.isArray(deletedIds) ? deletedIds : []);
  if (Array.isArray(baseRemoteData)) {
    const liveIds = new Set(srvList.map((row) => row?.id));
    for (const row of baseRemoteData) {
      if (row?.id && !liveIds.has(row.id)) deletedSet.add(row.id);
    }
  }

  if (name === 'sales') {
    const srvById = new Map();
    for (const s of srvList) {
      if (s && s.id && !deletedSet.has(s.id)) srvById.set(s.id, s);
    }

    const seenIds = new Set();
    const mergedSales = [];

    for (const locSale of locList) {
      if (!locSale) continue;
      if (!locSale.id) {
        mergedSales.push(locSale);
        continue;
      }
      if (deletedSet.has(locSale.id) || seenIds.has(locSale.id)) continue;
      seenIds.add(locSale.id);
      mergedSales.push(mergeSingleSale(locSale, srvById.get(locSale.id)));
    }

    for (const srvSale of srvList) {
      if (!srvSale || !srvSale.id) continue;
      if (deletedSet.has(srvSale.id) || seenIds.has(srvSale.id)) continue;
      seenIds.add(srvSale.id);
      mergedSales.push(srvSale);
    }

    const deduped = deduplicateSalesFolios(mergedSales);
    return deduped.sort((a, b) => parseIsoMs(b?.createdAt) - parseIsoMs(a?.createdAt));
  }

  if (name === 'products') {
    const srvById = new Map();
    for (const p of srvList) {
      if (p && p.id && !deletedSet.has(p.id)) srvById.set(p.id, p);
    }
    const baseById = Array.isArray(baseRemoteData)
      ? new Map(baseRemoteData.filter((p) => p && p.id).map((p) => [p.id, p]))
      : null;

    // Si se perdió la respuesta del guardado y el servidor ya contiene ese stock,
    // solo sumar los cambios posteriores a la copia enviada.
    const attempt = sentProducts ? JSON.parse(sentProducts) : null;
    const sentById = new Map((attempt || []).map((p) => [p.id, p]));

    const hasMovementDiffInputs =
      Array.isArray(localMovements) && Array.isArray(serverMovements);
    const serverMovIdSet = hasMovementDiffInputs
      ? new Set(serverMovements.map((m) => m?.id).filter(Boolean))
      : null;

    const stripStockFields = (prod) => {
      const { stockUnidades: _st, stockOperations: _ops, updatedAt: _up, ...rest } = prod || {};
      return JSON.stringify(rest);
    };

    const seenIds = new Set();
    const mergedProducts = [];

    for (const locProd of locList) {
      if (!locProd) continue;
      if (!locProd.id) {
        mergedProducts.push(locProd);
        continue;
      }
      if (deletedSet.has(locProd.id) || seenIds.has(locProd.id)) continue;
      seenIds.add(locProd.id);

      const srvProd = srvById.get(locProd.id);
      if (!srvProd) {
        mergedProducts.push(locProd);
        continue;
      }

      const sent = sentById.get(locProd.id);
      const previous = baseById?.get(locProd.id);
      const sentOperation = sent?.stockOperations?.at(-1);
      const acknowledged = sentOperation
        ? srvProd.stockOperations?.includes(sentOperation)
        : sent?.updatedAt && sent.updatedAt === srvProd.updatedAt && sent.stockUnidades === srvProd.stockUnidades;
      const baseProd = acknowledged ? sent : previous;
      const locTs = parseIsoMs(locProd.updatedAt);
      const srvTs = parseIsoMs(srvProd.updatedAt);

      let preferLocalMeta;
      if (baseProd && stripStockFields(locProd) === stripStockFields(baseProd)) {
        preferLocalMeta = false;
      } else if (baseProd && stripStockFields(srvProd) === stripStockFields(baseProd)) {
        preferLocalMeta = true;
      } else if (locTs !== srvTs) {
        preferLocalMeta = locTs > srvTs;
      } else if (baseProd) {
        preferLocalMeta = stripStockFields(locProd) !== stripStockFields(baseProd);
      } else {
        preferLocalMeta = true;
      }

      const metaMerged = preferLocalMeta
        ? { ...srvProd, ...locProd }
        : { ...locProd, ...srvProd };

      const L = num(locProd.stockUnidades, 0);
      const S = num(srvProd.stockUnidades, 0);
      let mergedStock;

      if (baseProd) {
        const B = num(baseProd.stockUnidades, 0);
        mergedStock = Math.max(0, S + (L - B));
      } else if (hasMovementDiffInputs) {
        const unsyncedMovs = localMovements.filter(
          (m) => m && m.productId === locProd.id && m.id && !serverMovIdSet.has(m.id),
        );
        if (unsyncedMovs.length > 0) {
          const unsyncedDelta = unsyncedMovs.reduce(
            (sum, m) => sum + num(m.deltaUnits, 0),
            0,
          );
          mergedStock = Math.max(0, S + unsyncedDelta);
        } else {
          mergedStock = preferLocalMeta ? L : S;
        }
      } else {
        mergedStock = preferLocalMeta ? L : S;
      }

      mergedProducts.push({
        ...metaMerged,
        ...stockHistory(srvProd, locProd.stockOperations || []),
        stockUnidades: mergedStock,
      });
    }

    for (const srvProd of srvList) {
      if (!srvProd || !srvProd.id) continue;
      if (deletedSet.has(srvProd.id) || seenIds.has(srvProd.id)) continue;
      seenIds.add(srvProd.id);
      mergedProducts.push(srvProd);
    }

    return mergedProducts;
  }

  // customers, expenses, movements, closings (y cualquier coleccion adicional por id)
  const srvById = new Map();
  for (const item of srvList) {
    if (item && item.id && !deletedSet.has(item.id)) srvById.set(item.id, item);
  }

  const seenIds = new Set();
  const merged = [];

  for (const locItem of locList) {
    if (!locItem) continue;
    if (!locItem.id) {
      merged.push(locItem);
      continue;
    }
    if (deletedSet.has(locItem.id) || seenIds.has(locItem.id)) continue;
    seenIds.add(locItem.id);

    const srvItem = srvById.get(locItem.id);
    if (!srvItem) {
      merged.push(locItem);
      continue;
    }

    const locTs = parseIsoMs(locItem.updatedAt || locItem.createdAt);
    const srvTs = parseIsoMs(srvItem.updatedAt || srvItem.createdAt);
    merged.push(srvTs > locTs ? { ...locItem, ...srvItem } : { ...srvItem, ...locItem });
  }

  for (const srvItem of srvList) {
    if (!srvItem || !srvItem.id) continue;
    if (deletedSet.has(srvItem.id) || seenIds.has(srvItem.id)) continue;
    seenIds.add(srvItem.id);
    merged.push(srvItem);
  }

  if (name === 'movements' || name === 'expenses' || name === 'closings') {
    merged.sort((a, b) => parseIsoMs(b?.createdAt) - parseIsoMs(a?.createdAt));
  }

  return merged;
}

function mergePendingDataset(name, localData, serverData, deletedIds = [], extra = {}) {
  return mergeDatasetsSmart(name, localData, serverData, {
    deletedIds,
    ...extra,
  });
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

const KNOWN_MOVEMENT_TYPES = new Set([
  'entrada',
  'salida',
  'ajuste',
  'venta',
  'anulacion',
  'devolucion',
]);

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

    if (!Number.isSafeInteger(qty)) throw new Error('Usa cantidades enteras.');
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
    const itemName = getProductName(prod);
    const components = prod.isCombo ? validateCombo(prod, prodMap) : [{ productId: prod.id, qty: 1 }];
    const cost = getUnitCostUsd(prod) || (prod.isCombo ? comboTotals(components, prodMap).cost : 0);
    const unitCostUsd = safeRound2(cost * factorUnidades);
    const breakdown = components.map((part) => {
      const component = prodMap.get(part.productId);
      const currentStock = stockCursor.get(part.productId) ?? num(component.stockUnidades, 0);
      const units = part.qty * unitsDeducted;
      if (!Number.isSafeInteger(units) || units > currentStock) {
        throw new Error('Cantidad no disponible para ' + getProductName(component) + '.');
      }
      const nextStock = currentStock - units;
      stockCursor.set(part.productId, nextStock);
      newMovements.push({
        id: makeId('mov_'),
        productId: part.productId,
        productName: getProductName(component),
        type: 'venta',
        deltaUnits: -units,
        previousStock: currentStock,
        newStock: nextStock,
        reason: prod.isCombo ? ' (Combo ' + itemName + ')' : '',
        userEmail: user?.email || '',
        userName: user?.name || '',
        createdAt: nowIso,
      });
      return { ...part, unitsDeducted: units };
    });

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
      ...(prod.isCombo ? { isCombo: true, comboBreakdown: breakdown } : {}),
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
  const saleId = makeId('sale_');
  const folio = `V-${String(nextFolioNum).padStart(4, '0')}`;

  for (const m of newMovements) {
    m.reason = 'Venta ' + folio + m.reason;
    m.folio = folio;
    m.saleId = saleId;
  }

  const subtotalUsd = safeRound2(
    lineItems.reduce((sum, it) => sum + num(it.lineTotalUsd, 0), 0),
  );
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
  const grossBs = safeRound2(subtotalUsd * rateApplied);
  const discountBs = payload.discountBs == null ? null
    : safeRound2(Math.min(grossBs, nonNegNum(payload.discountBs, 0)));
  const discountUsd = safeRound2(Math.min(subtotalUsd,
    discountBs === null ? nonNegNum(payload.discountUsd, 0) : discountBs / rateApplied,
  ));
  const totalUsd = safeRound2(Math.max(0, subtotalUsd - discountUsd));
  const totalBs = discountBs === null ? safeRound2(totalUsd * rateApplied) : safeRound2(grossBs - discountBs);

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
        totalAtPaymentUsd: totalUsd,
        totalPaidAfterUsd: paidUsd,
        balanceAfterUsd: balanceDueUsd,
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
    id: saleId,
    folio,
    items: lineItems,
    subtotalUsd,
    discountUsd,
    ...(discountBs !== null ? { discountBs } : {}),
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
    ...(paymentMethod === 'mixto' && payload.changeCurrency ? { changeCurrency: payload.changeCurrency } : {}),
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
      ? { ...p, ...stockHistory(p, [saleId]), stockUnidades: stockCursor.get(p.id), updatedAt: nowIso }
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
    amountBs,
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

  if (currentBalance <= 0) throw new Error('La nota ya está pagada.');
  const appliedUsd = safeRound2(Math.min(enteredUsd, currentBalance));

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
    amountBs: safeRound2(appliedUsd === enteredUsd ? posNum(amountBs, appliedUsd * currentRate)
      : appliedUsd * currentRate),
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

  if (nextBalanceDueUsd <= 0.009) {
    nextBalanceDueUsd = 0;
    nextStatus = 'fiado_pagado';
  }

  paymentRecord.totalAtPaymentUsd = totalUsd;
  paymentRecord.totalPaidAfterUsd = nextPaidUsd;
  paymentRecord.balanceAfterUsd = nextBalanceDueUsd;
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

function restoreSaleItems(sale, items, products, { type, reason, user, nowIso }) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const stock = new Map();
  const movements = [];
  const action = type === 'devolucion' ? 'Devolución' : 'Anulación';
  for (const item of items) {
    const units = item.unitsDeducted ?? item.qty * (item.factorUnidades || 1);
    const parts = item.isCombo ? item.comboBreakdown : [{ productId: item.productId, qty: 1 }];
    if (!parts?.length) throw new Error('Falta el detalle del combo vendido.');
    for (const part of parts) {
      const product = byId.get(part.productId);
      if (!product || product.isCombo) {
        throw new Error('No se puede reponer ' + (part.name || item.name) + '. Revisa el inventario.');
      }
      const deltaUnits = units * part.qty;
      if (!Number.isSafeInteger(deltaUnits) || deltaUnits < 1) {
        throw new Error('La cantidad a reponer no es válida.');
      }
      const previousStock = stock.get(product.id) ?? num(product.stockUnidades);
      const newStock = previousStock + deltaUnits;
      stock.set(product.id, newStock);
      movements.push({
        id: makeId('mov_'),
        productId: product.id,
        productName: getProductName(product),
        type,
        deltaUnits,
        previousStock,
        newStock,
        reason: action + ' ' + (sale.folio || sale.id) +
          (item.isCombo ? ' (Combo ' + item.name + ')' : '') + (reason ? ': ' + reason : ''),
        folio: sale.folio || '',
        saleId: sale.id,
        userEmail: user?.email || '',
        userName: user?.name || '',
        createdAt: nowIso,
      });
    }
  }
  const stockOperation = makeId('rev_');
  const nextProducts = products.map((p) => stock.has(p.id)
    ? { ...p, ...stockHistory(p, [stockOperation]), stockUnidades: stock.get(p.id), updatedAt: nowIso } : p);
  return { nextProducts, movements, restoredCount: stock.size };
}

export function restoreStockFromVoid(
  sale,
  products = [],
  { reason = '', user = null, nowIso = new Date().toISOString() } = {},
) {
  if (!sale || sale.status === 'anulada') return null;
  return {
    ...restoreSaleItems(sale, sale.items || [], products, { type: 'anulacion', reason, user, nowIso }),
    sale: {
      ...sale,
      status: 'anulada',
      cancelReason: String(reason || '').trim(),
      cancelledAt: nowIso,
      cancelledBy: user?.email || '',
      updatedAt: nowIso,
    },
  };
}

function resizeSaleItem(item, qty) {
  const unitsDeducted = qty * (item.factorUnidades || (item.mode === 'caja' ? item.unidadesPorCaja : 1));
  const lineTotalUsd = safeRound2(qty * item.unitPriceUsd);
  const next = { ...item, qty, unitsDeducted, unitsDelta: unitsDeducted, lineTotalUsd, subtotalUsd: lineTotalUsd };
  if (item.isCombo) {
    next.comboBreakdown = item.comboBreakdown.map((part) => ({
      ...part, unitsDeducted: part.qty * unitsDeducted,
    }));
  }
  return next;
}

// Cotizar y confirmar comparten exactamente el mismo prorrateo del descuento.
export function quotePartialReturn(sale, itemIndex, returnQty) {
  if (!sale || sale.status === 'anulada') throw new Error('La venta no está disponible.');
  const item = sale.items?.[itemIndex];
  if (!Number.isSafeInteger(itemIndex) || !item) throw new Error('Selecciona un producto de la venta.');
  if (!Number.isSafeInteger(returnQty) || returnQty < 1 || returnQty > item.qty) {
    throw new Error('Indica una cantidad entera entre 1 y ' + item.qty + '.');
  }
  const items = sale.items.slice();
  if (returnQty === item.qty) items.splice(itemIndex, 1);
  else items[itemIndex] = resizeSaleItem(item, item.qty - returnQty);

  const subtotalUsd = safeRound2(items.reduce((sum, line) => sum + num(line.lineTotalUsd ?? line.subtotalUsd), 0));
  const proportion = sale.subtotalUsd > 0 ? subtotalUsd / sale.subtotalUsd : 0;
  const rate = posNum(sale.rateApplied ?? sale.rate ?? sale.rateUsed, DEFAULT_SETTINGS.rateBcv);
  const discountBs = sale.discountBs == null ? null : safeRound2(sale.discountBs * proportion);
  const discountUsd = safeRound2(discountBs === null ? num(sale.discountUsd) * proportion : discountBs / rate);
  const totalUsd = safeRound2(Math.max(0, subtotalUsd - discountUsd));
  const totalBs = discountBs === null ? safeRound2(totalUsd * rate)
    : safeRound2(Math.max(0, safeRound2(subtotalUsd * rate) - discountBs));
  const amountUsd = safeRound2(sale.totalUsd - totalUsd);
  const amountBs = safeRound2((sale.totalBs ?? sale.totalUsd * rate) - totalBs);
  const credit = sale.paymentMethod === 'fiado';
  const previousPaid = credit ? nonNegNum(sale.paidUsd, 0) : sale.totalUsd;
  const paidUsd = Math.min(totalUsd, previousPaid);
  const balanceDueUsd = safeRound2(totalUsd - paidUsd);
  const refundUsd = safeRound2(previousPaid - paidUsd);
  const refundBs = credit ? safeRound2(refundUsd * rate) : amountBs;
  const status = !items.length ? 'anulada' : !credit ? 'pagada'
    : balanceDueUsd > 0.009 ? 'fiado_pendiente' : 'fiado_pagado';
  return {
    amountUsd, amountBs, refundUsd, refundBs,
    next: {
      items, subtotalUsd, discountUsd, ...(discountBs !== null ? { discountBs } : {}),
      totalUsd, totalBs, paidUsd, balanceDueUsd, balanceUsd: balanceDueUsd, status,
    },
  };
}

export function applyPartialReturnDraft(
  sale, products,
  { itemIndex, returnQty, reason = '', user, nowIso = new Date().toISOString(),
    refundMethod, accountId, accountLabel } = {},
) {
  const { next, ...amounts } = quotePartialReturn(sale, itemIndex, returnQty);
  const item = sale.items[itemIndex];
  const method = refundMethod || (['mixto', 'fiado'].includes(sale.paymentMethod)
    ? 'efectivo_usd' : sale.paymentMethod);
  const entry = {
    id: makeId('ret_'), itemIndex, productId: item.productId, name: item.name, mode: item.mode,
    qty: returnQty, ...amounts, reason: String(reason).trim(), refundMethod: method,
    ...(method === 'pago_movil' ? {
      accountId: accountId || sale.pagoMovilAccountId || '',
      accountLabel: accountLabel || sale.pagoMovilAccountLabel || '',
    } : {}),
    createdAt: nowIso, userEmail: user?.email || '', userName: user?.name || '',
  };
  const updatedSale = {
    ...sale, ...next,
    returns: [...(sale.returns || []), entry],
    updatedAt: nowIso,
    ...(next.status === 'anulada' ? {
      cancelledByReturn: true, cancelledAt: nowIso, cancelledBy: entry.userEmail, cancelReason: entry.reason,
    } : {}),
  };
  return {
    ...restoreSaleItems(sale, [resizeSaleItem(item, returnQty)], products, {
      type: 'devolucion', reason: entry.reason, user, nowIso,
    }),
    sale: updatedSale, returnRecord: entry,
  };
}

export function buildAbonoReceiptTextFromData(sale, payment, settings = DEFAULT_SETTINGS, activeRate) {
  if (!sale || !payment) return '';
  const cfg = normalizeSettings(settings);
  const method = payment.method || payment.paymentMethod || 'efectivo_usd';
  const account = payment.accountLabel || payment.pagoMovilAccountLabel ||
    cfg.pagoMovilAccounts.find((a) => a.id === (payment.accountId || payment.pagoMovilAccountId))?.label ||
    sale.pagoMovilAccountLabel;
  const label = formatPaymentMethodLabel(method) +
    (method === 'pago_movil' && account ? ' (' + account + ')' : '');
  const rate = posNum(payment.rateApplied, posNum(activeRate, sale.rateApplied || cfg.rateBcv));
  const amount = nonNegNum(payment.amountUsd);
  const { total, paid, balance } = abonoTotals(sale, payment, amount);
  const ref = payment.ref || payment.reference || payment.paymentRef;
  return [
    cfg.businessName.toUpperCase(),
    'COMPROBANTE DE ABONO',
    'Nota: ' + (sale.folio || sale.id),
    'Cliente: ' + (sale.customerName || 'Cliente'),
    'Fecha: ' + formatCaracasDateTime(payment.createdAt || sale.updatedAt),
    'Método: ' + label,
    ref && 'Referencia: ' + ref,
    'Abono: ' + formatUsd(amount) + ' / ' + formatBs(payment.amountBs ?? amount * rate),
    'Total nota: ' + formatUsd(total),
    'Abonado acumulado: ' + formatUsd(paid),
    balance > 0.009 ? 'Saldo restante: ' + formatUsd(balance) : 'PAGADO TOTALMENTE',
    cfg.whatsappFooter,
  ].filter(Boolean).join('\n');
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
  if (sale.discountBs > 0) {
    lines.push('Descuento: -' + formatBs(sale.discountBs));
  } else if (nonNegNum(sale.discountUsd, 0) > 0) {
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

  if (sale.changeBs > 0 || nonNegNum(sale.changeUsd, 0) > 0) {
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

function withFetchedRates(settings, rates) {
  const patch = {};
  if (rates.rateBcv > 0 && rates.rateBcv !== settings.rateBcv) patch.rateBcv = rates.rateBcv;
  if (rates.rateParalelo > 0 && rates.rateParalelo !== settings.rateParalelo) {
    patch.rateParalelo = rates.rateParalelo;
  }
  if (rates.rateEur > 0 && rates.rateEur !== settings.rateEur) {
    patch.rateEur = rates.rateEur;
  }
  if (rates.source && rates.source !== settings.rateSource) {
    patch.rateSource = rates.source;
  }
  const hasDateUpdate = Boolean(rates.updatedAt && rates.updatedAt !== settings.rateUpdatedAt);
  if (!Object.keys(patch).length && !hasDateUpdate) return settings;
  return { ...settings, ...patch, rateUpdatedAt: rates.updatedAt || settings.rateUpdatedAt };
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
  writingRef,
  datasetCommittersRef,
  movementsRef,
  getLocalDatasetValue,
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

    const applied = isApplyingRemoteRef.current[name];
    delete isApplyingRemoteRef.current[name];
    if (applied === value) {
      return undefined;
    }

    const json = JSON.stringify(value);
    const isDirty = Boolean(pendingSyncRef.current?.dirty?.[name]);

    if (json === lastRemoteJsonRef.current[name] && !isDirty) {
      return undefined;
    }

    if (!isDirty) markDirty(name);
    if (!online) {
      recomputeSyncStatus();
      return undefined;
    }

    clearTimeout(timerRef.current);
    const flush = async () => {
      // Evita que dos escrituras del mismo telefono se adelanten entre si.
      if (syncingSetRef.current.has(name)) {
        timerRef.current = setTimeout(flush, 350);
        return;
      }
      const remote = lastRemoteJsonRef.current;
      const baseJson = remote[name];
      const baseSnapshot = baseJson ? JSON.parse(baseJson) : null;
      syncingSetRef.current.add(name);
      errorSetRef.current.delete(name);
      recomputeSyncStatus();

      try {
        const remoteNow = await loadDataset(ORG_ID, name);
        // Un cambio local o realtime mientras esperabamos ya programo otra escritura.
        if (remote !== lastRemoteJsonRef.current || remote[name] !== baseJson ||
            getLocalDatasetValue(name) !== value) return;
        const remoteJson = JSON.stringify(remoteNow);
        let outgoing = value;
        if (remoteNow != null && remoteJson !== baseJson && remoteJson !== json) {
          outgoing = mergeDatasetsSmart(name, value, remoteNow, {
            deletedIds: pendingSyncRef.current.deleted[name] || [],
            localMovements: movementsRef.current,
            sentProducts: name === 'products' ? pendingSyncRef.current.productAttempt : null,
            baseRemoteData: baseSnapshot,
          });
          remote[name] = remoteJson;
          outgoing = datasetCommittersRef.current[name](outgoing);
          isApplyingRemoteRef.current[name] = outgoing;
        }
        const outgoingJson = JSON.stringify(outgoing);
        if (outgoingJson !== remoteJson) {
          if (name === 'products') markDirty(name, null, outgoingJson);
          writingRef.current[name] = outgoingJson;
          await saveDataset(ORG_ID, name, outgoing);
        }
        if (remote !== lastRemoteJsonRef.current) return;
        remote[name] = outgoingJson;
        if (getLocalDatasetValue(name) === outgoing) clearDirty(name);
        else if (name === 'products') markDirty(name, null, null);
        setLastSyncedAt(new Date().toISOString());
      } catch {
        if (remote === lastRemoteJsonRef.current) {
          errorSetRef.current.add(name);
          markDirty(name);
        }
      } finally {
        if (remote === lastRemoteJsonRef.current) {
          delete writingRef.current[name];
          syncingSetRef.current.delete(name);
          recomputeSyncStatus();
        }
      }
    };
    timerRef.current = setTimeout(flush, 350);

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
    writingRef,
    datasetCommittersRef,
    movementsRef,
    getLocalDatasetValue,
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
  const [closings, setClosingsState] = useState(() => {
    const stored = readLocal(LS_KEYS.closings, []);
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
  const closingsRef = useRef(closings);
  const settingsRef = useRef(settings);
  const pendingSyncRef = useRef(pendingSync);

  productsRef.current = products;
  salesRef.current = sales;
  customersRef.current = customers;
  expensesRef.current = expenses;
  movementsRef.current = movements;
  closingsRef.current = closings;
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
  const latestFetchedRatesRef = useRef({ rateBcv: 0, rateParalelo: 0, updatedAt: '' });
  const writingRef = useRef({});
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
    (datasetName, deletedId = null, productAttempt) => {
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
        const pending = { ...prev, dirty: nextDirty, deleted: nextDeleted };
        if (datasetName === 'products') {
          // Un fallo puede dejar el Kárdex guardado y el inventario pendiente, o al revés.
          pending.productBase = lastRemoteJsonRef.current.products ?? prev.productBase;
          if (productAttempt !== undefined) pending.productAttempt = productAttempt;
        }
        return pending;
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
        return { ...prev, dirty: nextDirty, deleted: nextDeleted };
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

  const commitClosings = useMemo(
    () => makeArrayCommitter(LS_KEYS.closings, closingsRef, setClosingsState),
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
    closings: commitClosings,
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
      case 'closings':
        return closingsRef.current;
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
    writingRef.current = {};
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

        const remote = lastRemoteJsonRef.current;
        // Leer los movimientos antes de conciliar el stock pendiente de otra sesion.
        const serverMovements = await loadDataset(ORG_ID, 'movements');
        for (const name of DATASETS) {
          try {
            const beforeRead = remote[name];
            const serverVal = name === 'movements' ? serverMovements : await loadDataset(ORG_ID, name);
            if (remote !== lastRemoteJsonRef.current) return false;
            if (beforeRead !== remote[name] || syncingSetRef.current.has(name)) continue;

            const isDirty = Boolean(pendingSyncRef.current.dirty[name]);
            const localVal = getLocalDatasetValue(name);
            const commit = datasetCommittersRef.current[name];
            let nextVal = serverVal;
            if (isDirty) {
              const deletedIds = pendingSyncRef.current.deleted[name] || [];
              const base = beforeRead ?? (name === 'products' ? pendingSyncRef.current.productBase : null);
              nextVal = mergePendingDataset(name, localVal, serverVal, deletedIds, {
                sentProducts: name === 'products' ? pendingSyncRef.current.productAttempt : null,
                localMovements: movementsRef.current,
                serverMovements,
                baseRemoteData: base ? JSON.parse(base) : null,
              });
            } else if (serverVal == null) {
              nextVal = name === 'products' ? cloneInitialCatalog() : name === 'settings' ? {} : [];
            }
            if (name === 'settings') {
              nextVal = withFetchedRates(normalizeSettings(nextVal), latestFetchedRatesRef.current);
            }

            // La escritura reactiva relee PocketBase antes de enviar cambios pendientes o tasas.
            remote[name] = JSON.stringify(serverVal);
            if (isDirty || serverVal == null ||
                (name === 'settings' && JSON.stringify(normalizeSettings(serverVal)) !== JSON.stringify(nextVal))) {
              markDirty(name);
              commit(nextVal);
            } else {
              isApplyingRemoteRef.current[name] = commit(nextVal);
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
          recomputeSyncStatus();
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
  }, [hasCloudAccess, online, getLocalDatasetValue, markDirty, recomputeSyncStatus]);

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

          const incomingJson = JSON.stringify(data);
          const previous = lastRemoteJsonRef.current[name];
          if (data == null || incomingJson === previous || incomingJson === writingRef.current[name]) return;
          const incoming = name === 'settings' ? normalizeSettings(data) : data;
          lastRemoteJsonRef.current[name] = incomingJson;
          if (pendingSyncRef.current.dirty[name]) {
            const localVal = getLocalDatasetValue(name);
            const deletedIds = pendingSyncRef.current.deleted[name] || [];
            const serverMovements = lastRemoteJsonRef.current.movements;
            const merged = mergePendingDataset(name, localVal, incoming, deletedIds, {
              localMovements: movementsRef.current,
              serverMovements: serverMovements ? JSON.parse(serverMovements) : null,
              sentProducts: name === 'products' ? pendingSyncRef.current.productAttempt : null,
              baseRemoteData: previous ? JSON.parse(previous) : null,
            });
            if (name === 'products') markDirty(name, null, null);
            // Sigue pendiente. El efecto debe enviar la fusion, sin volver a aplicar el delta.
            commit(merged);
            return;
          }

          isApplyingRemoteRef.current[name] = commit(incoming);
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
    markDirty,
    getLocalDatasetValue,
    resetCloudRefs,
  ]);

  // Sincronizacion reactiva de los datasets hacia PocketBase
  const syncCommon = {
    hasCloudAccess,
    connected,
    online,
    hydratedRef,
    lastRemoteJsonRef,
    isApplyingRemoteRef,
    writingRef,
    datasetCommittersRef,
    movementsRef,
    getLocalDatasetValue,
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
  useDatasetSync({ name: 'closings', value: closings, ...syncCommon });
  useDatasetSync({ name: 'settings', value: settings, ...syncCommon });

  // ---- Actualizacion automatica de tasas BCV/EUR/Paralelo (API Finve) y refresco inteligente ----
  const refreshBcvRate = useCallback(async () => {
    try {
      const unified = await fetchUnifiedRates();
      if (unified && !unified.fromCache) {
        const rateBcv = posNum(unified.rate, 0);
        const rateParalelo = posNum(unified.paraleloRate, 0);
        const rateEur = posNum(unified.eurRate, 0);
        if (rateBcv || rateParalelo || rateEur) {
          const rates = {
            rateBcv,
            rateParalelo,
            rateEur,
            source: String(unified.source || '').trim(),
            updatedAt: extractRateDate(unified),
          };
          latestFetchedRatesRef.current = rates;
          const next = withFetchedRates(settingsRef.current, rates);
          if (next !== settingsRef.current) commitSettings(next);
        }
      }
    } catch {
      /* mantener ultimas tasas validas guardadas si no hay red */
    }
    const current = settingsRef.current;
    return {
      rateBcv: current.rateBcv,
      rateParalelo: current.rateParalelo,
      rateEur: current.rateEur || 0,
      rateUpdatedAt: current.rateUpdatedAt,
      rateSource: current.rateSource || '',
    };
  }, [commitSettings]);

  const syncRatesInBackground = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
    await refreshBcvRate();
    return true;
  }, [refreshBcvRate]);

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

    const rateIntervalId = window.setInterval(() => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      syncRatesInBackground().catch(() => {});
    }, 15 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnlineRefresh);
      window.clearInterval(rateIntervalId);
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
      if (!isDemo && pbAuth) {
        assertCanPerform(role, ACTIONS.INVENTORY_CREATE);
        if (prodData?.isCombo) assertCanPerform(role, ACTIONS.INVENTORY_EDIT_PRICE);
      }
      const stock = prodData?.isCombo ? 0 : nonNegNum(prodData?.stockUnidades, 0);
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

      if (newProduct.isCombo) {
        newProduct.comboItems = validateCombo(newProduct, new Map(productsRef.current.map((p) => [p.id, p])));
      }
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
        if (pbAuth) markDirty('movements');
      }

      if (pbAuth) markDirty('products');
      return newProduct;
    },
    [commitProducts, commitMovements, user, pbAuth, markDirty, isDemo, role],
  );

  const updateProduct = useCallback(
    (id, patch) => {
      if (!id || !patch || typeof patch !== 'object') return null;
      if (!isDemo && pbAuth) {
        const restricted = ['precioUnidadUsd', 'precioCajaUsd', 'costoCajaUsd', 'costoUnidadUsd', 'isCombo', 'comboItems'];
        if (restricted.some((key) => Object.hasOwn(patch, key))) {
          assertCanPerform(role, ACTIONS.INVENTORY_EDIT_PRICE);
        }
      }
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

      if (updated.isCombo) {
        ensureNotComponent(id, productsRef.current);
        if (!existing.isCombo && prevStock > 0) {
          throw new Error('Ajusta las existencias a cero antes de convertir este producto en combo.');
        }
        updated.comboItems = validateCombo(updated, new Map(productsRef.current.map((p) => [p.id, p])));
        updated.stockUnidades = 0;
      } else if (existing.isCombo) {
        updated.comboItems = [];
      }
      if (updated.stockUnidades !== prevStock) {
        Object.assign(updated, stockHistory(existing, [makeId('rev_')]));
      }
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
        if (pbAuth) markDirty('movements');
      }

      if (pbAuth) markDirty('products');
      return updated;
    },
    [commitProducts, commitMovements, user, pbAuth, markDirty, isDemo, role],
  );

  const deleteProduct = useCallback(
    (id) => {
      if (!isDemo && pbAuth) {
        assertCanPerform(role, ACTIONS.INVENTORY_DELETE);
      }
      if (!id) return false;
      const existing = productsRef.current.find((p) => p.id === id);
      if (!existing) return false;

      ensureNotComponent(id, productsRef.current);
      // Elimina del catalogo activo; el historial de ventas conserva su snapshot propio
      commitProducts((prev) => prev.filter((p) => p.id !== id));
      if (pbAuth) markDirty('products', id);
      return true;
    },
    [isDemo, pbAuth, role, commitProducts, markDirty],
  );

  const adjustStock = useCallback(
    (productId, deltaUnits, typeOrReason, maybeReason) => {
      const prod = productsRef.current.find((p) => p.id === productId);
      if (!prod) return null;

      if (prod.isCombo) throw new Error('Ajusta las existencias de los componentes del combo.');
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
        ...stockHistory(prod, [makeId('rev_')]),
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

      if (pbAuth) {
        markDirty('products');
        markDirty('movements');
      }
      return updated;
    },
    [commitProducts, commitMovements, user, pbAuth, markDirty],
  );

  const resetCatalogToSeed = useCallback(() => {
    if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.SETTINGS_MANAGE);
    const seeded = cloneInitialCatalog();
    commitProducts(seeded);
    if (pbAuth) markDirty('products');
    return seeded;
  }, [commitProducts, pbAuth, markDirty, isDemo, role]);

  // ---- Clientes ----
  const addCustomer = useCallback(
    ({ name, phone = '', cedula = '', address = '', notes = '' } = {}) => {
      if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.CUSTOMER_MANAGE);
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
      if (pbAuth) markDirty('customers');
      return created;
    },
    [commitCustomers, pbAuth, markDirty, isDemo, role],
  );

  const updateCustomer = useCallback(
    (id, patch) => {
      if (!id || !patch || typeof patch !== 'object') return null;
      if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.CUSTOMER_MANAGE);
      const existing = customersRef.current.find((c) => c.id === id);
      if (!existing) return null;

      const updated = {
        ...existing,
        ...patch,
        id: existing.id,
        updatedAt: new Date().toISOString(),
      };
      commitCustomers((prev) => prev.map((c) => (c.id === id ? updated : c)));
      if (pbAuth) markDirty('customers');
      return updated;
    },
    [commitCustomers, pbAuth, markDirty, isDemo, role],
  );

  const deleteCustomer = useCallback((id) => {
    if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.INVENTORY_DELETE);
    if (!id || !customersRef.current.some((c) => c.id === id)) return false;
    const hasDebt = salesRef.current.some((sale) =>
      sale.customerId === id && sale.status !== 'anulada' &&
      num(sale.balanceDueUsd ?? sale.balanceUsd) > 0.009);
    if (hasDebt) throw new Error('No puedes eliminar un cliente con deuda pendiente.');
    commitCustomers((prev) => prev.filter((c) => c.id !== id));
    markDirty('customers', id);
    return true;
  }, [commitCustomers, markDirty, isDemo, pbAuth, role]);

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
      if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.SALE_CREATE);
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

      if (pbAuth) {
        markDirty('products');
        markDirty('movements');
        markDirty('sales');
      }

      return finalSale;
    },
    [
      rateMode,
      user,
      isDemo,
      role,
      addCustomer,
      commitProducts,
      commitMovements,
      commitSales,
      pbAuth,
      markDirty,
    ],
  );

  const applySaleReversal = useCallback((saleId, options, buildDraft) => {
    if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.SALE_VOID);
    const sale = salesRef.current.find((s) => s.id === saleId);
    if (options.expectedUpdatedAt && sale?.updatedAt !== options.expectedUpdatedAt) {
      throw new Error('La venta cambió. Vuelve a abrirla y revisa los importes.');
    }
    const result = buildDraft(sale, productsRef.current, { ...options, user });
    if (!result) return null;
    if (result.restoredCount) {
      commitProducts(result.nextProducts);
      commitMovements((prev) => [...result.movements, ...prev]);
      markDirty('products');
      markDirty('movements');
    }
    commitSales((prev) => prev.map((s) => s.id === saleId ? result.sale : s));
    markDirty('sales');
    return result.sale;
  }, [isDemo, pbAuth, role, user, commitProducts, commitMovements, commitSales, markDirty]);

  const cancelSale = useCallback(
    (saleId, reason = '') => applySaleReversal(saleId, { reason }, restoreStockFromVoid),
    [applySaleReversal],
  );

  const returnSaleItem = useCallback(
    (saleId, options) => applySaleReversal(saleId, options, applyPartialReturnDraft),
    [applySaleReversal],
  );

  const registerDebtPayment = useCallback(
    (saleId, payment = {}) => {
      if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.DEBT_PAYMENT);
      if (!saleId) return null;
      const sale = salesRef.current.find((s) => s.id === saleId);
      const updatedSale = applyDebtPaymentDraft(sale, payment, {
        settings: settingsRef.current, rateMode, user,
      });
      if (!updatedSale) return null;

      commitSales((prev) => prev.map((s) => (s.id === saleId ? updatedSale : s)));
      if (pbAuth) markDirty('sales');
      return updatedSale;
    },
    [rateMode, user, commitSales, pbAuth, markDirty, isDemo, role],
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
      if (pbAuth) markDirty('expenses');
      return expense;
    },
    [activeRate, user, commitExpenses, pbAuth, markDirty],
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
      if (pbAuth) markDirty('expenses', id);
      return true;
    },
    [isDemo, pbAuth, role, commitExpenses, markDirty],
  );

  const createCashClosing = useCallback((payload) => {
    if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.CASH_CLOSE);
    const closing = {
      id: makeId('cls_'),
      ...buildCashClosing(payload, {
        sales: salesRef.current, expenses: expensesRef.current, settings: settingsRef.current,
        activeRate, user,
      }),
    };
    commitClosings((prev) => [closing, ...prev]);
    markDirty('closings');
    return closing;
  }, [activeRate, commitClosings, isDemo, pbAuth, role, user, markDirty]);

  const deleteCashClosing = useCallback((id) => {
    if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.SETTINGS_MANAGE);
    if (!closingsRef.current.some((entry) => entry.id === id)) return false;
    commitClosings((prev) => prev.filter((entry) => entry.id !== id));
    markDirty('closings', id);
    return true;
  }, [commitClosings, isDemo, pbAuth, role, markDirty]);

  // ---- Configuracion, Tasas y Backup ----
  const updateSettings = useCallback(
    (patch) => {
      if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.SETTINGS_MANAGE);
      if (!patch || typeof patch !== 'object') return settingsRef.current;
      const updated = commitSettings((prev) => ({
        ...prev,
        ...patch,
        updatedAt: new Date().toISOString(),
      }));
      if (patch.defaultRateMode === 'bcv' || patch.defaultRateMode === 'paralelo') {
        setRateModeState(patch.defaultRateMode);
      }
      if (pbAuth) markDirty('settings');
      return updated;
    },
    [commitSettings, pbAuth, markDirty, isDemo, role],
  );

  const exportBackupJson = useCallback(
    () => ({
      version: 1,
      exportedAt: new Date().toISOString(),
      products: productsRef.current,
      sales: salesRef.current,
      customers: customersRef.current,
      expenses: expensesRef.current,
      movements: movementsRef.current,
      closings: closingsRef.current,
      settings: settingsRef.current,
    }),
    [],
  );

  const importBackupJson = useCallback(
    (snapshot) => {
      if (!isDemo && pbAuth) assertCanPerform(role, ACTIONS.SETTINGS_MANAGE);
      if (!snapshot || typeof snapshot !== 'object') {
        throw new Error('El archivo de respaldo no tiene un formato JSON valido.');
      }

      const hasValidDataset =
        Array.isArray(snapshot.products) ||
        Array.isArray(snapshot.sales) ||
        Array.isArray(snapshot.customers) ||
        Array.isArray(snapshot.expenses) ||
        Array.isArray(snapshot.movements) ||
        Array.isArray(snapshot.closings) ||
        (snapshot.settings && typeof snapshot.settings === 'object');

      if (!hasValidDataset) {
        throw new Error('El respaldo no contiene datos compatibles con Bodeguita Rosita.');
      }

      if (Array.isArray(snapshot.products)) commitProducts(snapshot.products);
      if (Array.isArray(snapshot.sales)) commitSales(snapshot.sales);
      if (Array.isArray(snapshot.customers)) commitCustomers(snapshot.customers);
      if (Array.isArray(snapshot.expenses)) commitExpenses(snapshot.expenses);
      if (Array.isArray(snapshot.closings)) commitClosings(snapshot.closings);
      if (Array.isArray(snapshot.movements)) commitMovements(snapshot.movements);
      if (snapshot.settings && typeof snapshot.settings === 'object') {
        commitSettings(normalizeSettings(snapshot.settings));
      }

      if (pbAuth) {
        for (const name of DATASETS) {
          if (Array.isArray(snapshot[name]) || (name === 'settings' && snapshot.settings)) markDirty(name);
        }
      }

      return {
        ok: true,
        counts: {
          products: productsRef.current.length,
          sales: salesRef.current.length,
          customers: customersRef.current.length,
          expenses: expensesRef.current.length,
          movements: movementsRef.current.length,
          closings: closingsRef.current.length,
        },
      };
    },
    [
      commitProducts,
      commitSales,
      commitCustomers,
      commitExpenses,
      commitMovements,
      commitClosings,
      commitSettings,
      isDemo,
      role,
      pbAuth,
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

  const buildAbonoReceiptText = useCallback(
    (sale, payment) => buildAbonoReceiptTextFromData(sale, payment, settingsRef.current, activeRate),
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
      closings,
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
      deleteCustomer,
      // Ventas / POS
      findDuplicateProof,
      createSale,
      cancelSale,
      returnSaleItem,
      registerDebtPayment,
      // Gastos
      addExpense,
      deleteExpense,
      createCashClosing,
      deleteCashClosing,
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
      buildAbonoReceiptText,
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
      closings,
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
      deleteCustomer,
      findDuplicateProof,
      createSale,
      cancelSale,
      returnSaleItem,
      registerDebtPayment,
      addExpense,
      deleteExpense,
      createCashClosing,
      deleteCashClosing,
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
      buildAbonoReceiptText,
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
