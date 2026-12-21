import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  AlertTriangle,
  DollarSign,
  Package,
  UserPlus,
  Check,
  ArrowUpDown,
  Copy,
  Smartphone,
  Camera,
} from 'lucide-react';
import pb from '../lib/pocketbase.js';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd, parseVeNumber, round2 } from '../lib/rates.js';
import { can, ACTIONS } from '../lib/permissions.js';
import { isComboProduct, computeComboEffectiveStock, formatComboComponentsSummary } from '../lib/combos.js';
import { matchesSearchQuery } from '../lib/search.js';
import { computeFileSha256, verifyPaymentProofClient } from '../lib/paymentProof.js';
import ReceiptModal from '../components/ReceiptModal.jsx';

const POS_DRAFT_STORAGE_KEY = 'rosita_pos_draft_v1';

function numVe(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseVeNumber(value, 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function readInitialPosDraft() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(POS_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function copyPlainText(text) {
  const value = String(text || '').trim();
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch {
      return false;
    }
  }
}

function buildOcrPillResult({ ocrRes, dupCheck, expectedBs, detectedRef }) {
  if (dupCheck?.duplicateSha || dupCheck?.duplicateRef) {
    const folioTag = dupCheck.matchedFolio ? ` (${dupCheck.matchedFolio})` : '';
    return {
      tone: 'danger',
      pillText: dupCheck.duplicateSha ? `Imagen ya usada${folioTag}` : `Ref duplicada${folioTag}`,
      detailText: 'Este comprobante o referencia ya aparece en otra operacion.',
    };
  }
  if (ocrRes?.status === 'verified') {
    const parts = [
      'Verificado',
      detectedRef ? `Ref ${detectedRef}` : '',
      ocrRes.amountBs ? formatBs(ocrRes.amountBs) : '',
    ].filter(Boolean);
    return {
      tone: 'verified',
      pillText: parts.join(' · '),
      detailText: ocrRes.bank ? `Banco: ${ocrRes.bank}` : '',
    };
  }
  if (ocrRes?.status === 'amount_mismatch') {
    return {
      tone: 'warning',
      pillText: ocrRes.amountBs ? `Monto distinto: ${formatBs(ocrRes.amountBs)}` : 'Monto no coincide',
      detailText: expectedBs > 0 ? `Esperado aprox.: ${formatBs(expectedBs)}` : '',
    };
  }
  const reason =
    Array.isArray(ocrRes?.suspicionReasons) && ocrRes.suspicionReasons.length > 0
      ? ocrRes.suspicionReasons[0]
      : ocrRes?.error || '';
  return {
    tone: 'neutral',
    pillText: ocrRes?.ok === false ? 'OCR no disponible - manual' : 'Revisar manualmente',
    detailText: reason,
  };
}

const PAYMENT_METHODS = [
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'pago_movil', label: 'Pago Movil' },
  { id: 'efectivo_bs', label: 'Efectivo Bs' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'punto', label: 'Punto' },
  { id: 'mixto', label: 'Mixto' },
  { id: 'fiado', label: 'Fiado' },
];

const EMPTY_MIXTO_AMOUNTS = {
  efectivo_usd: '',
  pago_movil: '',
  zelle: '',
  efectivo_bs: '',
  punto: '',
};

export default function PosView({ onGoInventory }) {
  const {
    products = [],
    role,
    isDemo,
    categories: storeCategories = [],
    customers = [],
    settings = {},
    activeRate = 0,
    rateMode = 'bcv',
    setRateMode,
    updateProduct,
    addCustomer,
    createSale,
    findDuplicateProof,
  } = useStore();

  const canEditPrice = can(role, ACTIONS.INVENTORY_EDIT_PRICE, { isDemo });
  const initialDraftRef = useRef(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = readInitialPosDraft();
  }
  const initialDraft = initialDraftRef.current;

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [onlyZeroPrice, setOnlyZeroPrice] = useState(false);

  // Inline quick price editor state: { [productId]: { unit: string, box: string } }
  const [priceDrafts, setPriceDrafts] = useState({});
  const [savingPriceId, setSavingPriceId] = useState(null);

  // Cart & Checkout state (restaurado desde borrador local si existe)
  const [cart, setCart] = useState(() =>
    Array.isArray(initialDraft?.cart) ? initialDraft.cart : [],
  );
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [customerId, setCustomerId] = useState(() =>
    typeof initialDraft?.customerId === 'string' ? initialDraft.customerId : '',
  );
  const [newCustOpen, setNewCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustCedula, setNewCustCedula] = useState('');

  const [discountUsd, setDiscountUsd] = useState(() =>
    typeof initialDraft?.discountUsd === 'string' ? initialDraft.discountUsd : '',
  );
  const [discountMode, setDiscountMode] = useState(() => {
    const mode = initialDraft?.discountMode;
    return mode === 'pct' || mode === 'bs' ? mode : 'usd';
  });
  const [paymentMethod, setPaymentMethod] = useState(() =>
    typeof initialDraft?.paymentMethod === 'string' && initialDraft.paymentMethod
      ? initialDraft.paymentMethod
      : 'efectivo_usd',
  );
  const [pagoMovilAccountId, setPagoMovilAccountId] = useState(() =>
    typeof initialDraft?.pagoMovilAccountId === 'string' ? initialDraft.pagoMovilAccountId : '',
  );
  const [reference, setReference] = useState(() =>
    typeof initialDraft?.reference === 'string' ? initialDraft.reference : '',
  );
  const [mixtoAmounts, setMixtoAmounts] = useState(() => ({
    ...EMPTY_MIXTO_AMOUNTS,
    ...(initialDraft?.mixtoAmounts && typeof initialDraft.mixtoAmounts === 'object'
      ? initialDraft.mixtoAmounts
      : {}),
  }));
  const [changeCurrency, setChangeCurrency] = useState(initialDraft?.changeCurrency || '');
  const [receivedInput, setReceivedInput] = useState('');
  const [receivedCurrency, setReceivedCurrency] = useState('USD');
  const [fiadoAbonoUsd, setFiadoAbonoUsd] = useState('');
  const [saleNote, setSaleNote] = useState(() =>
    typeof initialDraft?.saleNote === 'string' ? initialDraft.saleNote : '',
  );

  const [proofHash, setProofHash] = useState('');
  const [proofPreview, setProofPreview] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofPill, setProofPill] = useState(null);
  const [proofMeta, setProofMeta] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastSale, setLastSale] = useState(null);
  const [copiedPmId, setCopiedPmId] = useState(null);
  const [copiedChipKey, setCopiedChipKey] = useState(null);

  useEffect(() => {
    return () => {
      if (proofPreview) {
        try {
          URL.revokeObjectURL(proofPreview);
        } catch {
          /* noop */
        }
      }
    };
  }, [proofPreview]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return undefined;
    const timer = setTimeout(() => {
      try {
        const hasMixto = Object.values(mixtoAmounts).some((v) => String(v || '').trim() !== '');
        const hasDraftData =
          cart.length > 0 ||
          Boolean(customerId) ||
          Boolean(String(discountUsd || '').trim()) ||
          Boolean(String(reference || '').trim()) ||
          Boolean(String(saleNote || '').trim()) ||
          hasMixto;
        if (!hasDraftData) {
          window.localStorage.removeItem(POS_DRAFT_STORAGE_KEY);
          return;
        }
        window.localStorage.setItem(
          POS_DRAFT_STORAGE_KEY,
          JSON.stringify({
            cart,
            customerId,
            discountUsd,
            discountMode,
            paymentMethod,
            pagoMovilAccountId,
            reference,
            mixtoAmounts,
            changeCurrency,
            saleNote,
          }),
        );
      } catch {
        /* ignore quota errors */
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [
    cart,
    customerId,
    discountUsd,
    discountMode,
    paymentMethod,
    pagoMovilAccountId,
    reference,
    mixtoAmounts,
    changeCurrency,
    saleNote,
  ]);

  const clearPosProof = () => {
    setProofHash('');
    setProofLoading(false);
    setProofPill(null);
    setProofMeta(null);
    setProofPreview((prev) => {
      if (prev) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          /* noop */
        }
      }
      return '';
    });
  };

  const activePagoMovilAccounts = useMemo(() => {
    const list = Array.isArray(settings?.pagoMovilAccounts) ? settings.pagoMovilAccounts : [];
    return list.filter((a) => a && a.active !== false && (a.phone || a.cedula || a.bank));
  }, [settings?.pagoMovilAccounts]);

  const selectedPmAccount = useMemo(() => {
    if (activePagoMovilAccounts.length === 0) return null;
    return (
      activePagoMovilAccounts.find((a) => a.id === pagoMovilAccountId) ||
      activePagoMovilAccounts[0]
    );
  }, [activePagoMovilAccounts, pagoMovilAccountId]);

  const handleCopyPagoMovil = async (acc) => {
    const text = `${acc.bank || 'BDV'} ${acc.phone || ''} ${acc.cedula || ''}`.trim();
    const ok = await copyPlainText(text);
    if (ok) {
      setCopiedPmId(acc.id);
      setTimeout(() => setCopiedPmId((curr) => (curr === acc.id ? null : curr)), 1800);
    }
  };

  const handleCopyPmChip = async (chipKey, value) => {
    const ok = await copyPlainText(value);
    if (ok) {
      setCopiedChipKey(chipKey);
      setTimeout(() => setCopiedChipKey((curr) => (curr === chipKey ? null : curr)), 1600);
    }
  };

  const bcvRate = Number(settings?.rateBcv || settings?.bcvRate || activeRate || 940.77);
  const parallelRate = Number(
    settings?.rateParalelo || settings?.parallelRate || settings?.usdtRate || activeRate || 1076.04,
  );
  const normalizedRateMode =
    String(rateMode || 'bcv').toLowerCase().includes('par') ||
    String(rateMode || '').toLowerCase() === 'usdt'
      ? 'paralelo'
      : 'bcv';
  const currentRate =
    Number(activeRate || 0) > 0
      ? Number(activeRate)
      : normalizedRateMode === 'paralelo'
        ? parallelRate
        : bcvRate;

  const prodById = useMemo(
    () => new Map(products.filter((p) => p && p.id).map((p) => [p.id, p])),
    [products],
  );

  const activeProducts = useMemo(
    () => products.filter((p) => p?.activo !== false),
    [products],
  );

  const categories = useMemo(() => {
    if (Array.isArray(storeCategories) && storeCategories.length > 0) {
      return storeCategories;
    }
    const set = new Set();
    activeProducts.forEach((p) => {
      const cat = p?.category || p?.categoria;
      if (cat) set.add(cat);
    });
    return Array.from(set);
  }, [storeCategories, activeProducts]);

  const zeroPriceCount = useMemo(
    () => activeProducts.filter((p) => Number(p?.precioUnidadUsd || 0) <= 0).length,
    [activeProducts],
  );

  const filteredProducts = useMemo(() => {
    const hasQ = Boolean(String(deferredQuery || '').trim());
    return activeProducts.filter((p) => {
      const cat = p?.category || p?.categoria;
      const name = p?.name || p?.nombre || '';
      if (onlyZeroPrice && Number(p?.precioUnidadUsd || 0) > 0) return false;
      if (selectedCategory !== 'Todas' && cat !== selectedCategory) return false;
      if (!hasQ) return true;
      const comboText = isComboProduct(p) ? formatComboComponentsSummary(p, prodById) : '';
      return matchesSearchQuery([name, p?.sku, p?.brand, cat, p?.calibre, comboText], deferredQuery);
    });
  }, [activeProducts, deferredQuery, selectedCategory, onlyZeroPrice, prodById]);

  // Calculate total units already reserved in cart per productId
  const reservedUnitsByProduct = useMemo(() => {
    const map = {};
    for (const item of cart) {
      const mult = item.mode === 'caja' ? Number(item.unidadesPorCaja || 1) : 1;
      map[item.productId] = (map[item.productId] || 0) + item.qty * mult;
    }
    return map;
  }, [cart]);

  // Total component/product units demanded across direct lines + combos in cart
  const demandedUnitsByProduct = useMemo(() => {
    const map = {};
    for (const item of cart) {
      const mult = item.mode === 'caja' ? Number(item.unidadesPorCaja || 1) : 1;
      const itemUnits = item.qty * mult;
      const prod = prodById.get(item.productId);
      if (isComboProduct(prod)) {
        for (const ci of prod.comboItems) {
          if (!ci?.productId) continue;
          const compQty = Math.max(1, Number(ci.qty || 1));
          map[ci.productId] = (map[ci.productId] || 0) + itemUnits * compQty;
        }
      } else {
        map[item.productId] = (map[item.productId] || 0) + itemUnits;
      }
    }
    return map;
  }, [cart, prodById]);

  const openInlinePriceEditor = (product) => {
    if (!canEditPrice) return;
    setPriceDrafts((prev) => ({
      ...prev,
      [product.id]: {
        unit: Number(product.precioUnidadUsd || 0) > 0 ? String(product.precioUnidadUsd) : '',
        box: Number(product.precioCajaUsd || 0) > 0 ? String(product.precioCajaUsd) : '',
      },
    }));
  };

  const closeInlinePriceEditor = (productId) => {
    setPriceDrafts((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const handleSaveInlinePrice = async (product) => {
    const draft = priceDrafts[product.id];
    if (!canEditPrice || !draft) return;
    const unitPrice = round2(numVe(draft.unit));
    const unitsPerBox = Math.max(1, Number(product.unidadesPorCaja || 1));
    let boxPrice = round2(numVe(draft.box));
    if (boxPrice <= 0 && unitPrice > 0 && unitsPerBox > 1) {
      boxPrice = round2(unitPrice * unitsPerBox);
    }
    if (unitPrice <= 0) {
      setErrorMsg(`Ingresa un precio unitario mayor a $0 para "${product.name}".`);
      return;
    }

    setErrorMsg('');
    setSavingPriceId(product.id);
    try {
      await updateProduct(product.id, {
        precioUnidadUsd: unitPrice,
        precioCajaUsd: boxPrice,
      });
      closeInlinePriceEditor(product.id);
    } catch (err) {
      setErrorMsg(String(err?.message || 'Error guardando precio.'));
    } finally {
      setSavingPriceId(null);
    }
  };

  const addToCart = (product, mode = 'unidad', qtyDelta = 1) => {
    setErrorMsg('');
    const stepQty = Math.max(1, Math.floor(Number(qtyDelta) || 1));
    const unitPrice = Number(product.precioUnidadUsd || 0);
    const unitsPerBox = Math.max(1, Number(product.unidadesPorCaja || 1));
    const boxPrice =
      Number(product.precioCajaUsd || 0) > 0
        ? Number(product.precioCajaUsd)
        : round2(unitPrice * unitsPerBox);

    if (unitPrice <= 0 && (mode === 'unidad' || boxPrice <= 0)) {
      openInlinePriceEditor(product);
      return;
    }

    const stockUnits = computeComboEffectiveStock(product, prodById);
    const chosenPrice = mode === 'caja' ? boxPrice : unitPrice;
    const prodName = product.name || product.nombre || 'Producto';

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.mode === mode);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, qty: item.qty + stepQty } : item));
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: prodName,
          mode,
          qty: stepQty,
          unitPriceUsd: chosenPrice,
          unidadesPorCaja: unitsPerBox,
          baseUnitPriceUsd: unitPrice,
          baseBoxPriceUsd: boxPrice,
          maxStockUnits: stockUnits,
        },
      ];
    });
  };

  const updateCartItemQty = (index, nextQty) => {
    setErrorMsg('');
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((_, i) => i !== index));
      return;
    }

    setCart((prev) => prev.map((item, i) => (i === index ? { ...item, qty: nextQty } : item)));
  };

  const updateCartItemMode = (index, nextMode) => {
    setErrorMsg('');
    const target = cart[index];
    if (!target || target.mode === nextMode) return;
    const product = products.find((p) => p.id === target.productId);

    const nextPrice =
      nextMode === 'caja'
        ? Number(product?.precioCajaUsd || 0) ||
          round2(Number(product?.precioUnidadUsd || target.baseUnitPriceUsd) * target.unidadesPorCaja)
        : Number(product?.precioUnidadUsd ?? target.baseUnitPriceUsd);

    setCart((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, mode: nextMode, unitPriceUsd: nextPrice } : item,
      ),
    );
  };

  const updateCartItemPrice = (index, val) => {
    const parsed = Math.max(0, numVe(val));
    setCart((prev) =>
      prev.map((item, i) => (i === index ? { ...item, unitPriceUsd: parsed } : item)),
    );
  };

  const removeCartItem = (index) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const subtotalUsd = useMemo(
    () => round2(cart.reduce((acc, item) => acc + item.qty * Number(item.unitPriceUsd || 0), 0)),
    [cart],
  );
  const subtotalBs = round2(subtotalUsd * currentRate);
  const discountBs = discountMode === 'bs'
    ? Math.min(subtotalBs, Math.max(0, round2(numVe(discountUsd))))
    : 0;
  const discountNum = useMemo(() => {
    if (subtotalUsd <= 0) return 0;
    if (discountMode === 'pct') {
      const pct = Math.min(100, Math.max(0, numVe(discountUsd)));
      return round2(subtotalUsd * (pct / 100));
    }
    if (discountMode === 'bs') {
      return currentRate > 0 ? Math.min(subtotalUsd, round2(discountBs / currentRate)) : 0;
    }
    return Math.min(subtotalUsd, Math.max(0, round2(numVe(discountUsd))));
  }, [subtotalUsd, discountMode, discountUsd, discountBs, currentRate]);

  const roundBsDiscount = subtotalBs > 1 ? round2(subtotalBs % (subtotalBs >= 10 ? 10 : 1)) : 0;
  const totalUsd = round2(Math.max(0, subtotalUsd - discountNum));
  // Un céntimo de dólar puede equivaler a varios bolívares.
  const totalBs = discountBs > 0 ? round2(subtotalBs - discountBs) : round2(totalUsd * currentRate);
  const hasDiscount = discountNum > 0 || discountBs > 0;

  const receivedNum = Math.max(0, numVe(receivedInput));
  const receivedUsdEquivalent = useMemo(() => {
    if (receivedNum <= 0) return 0;
    if (receivedCurrency === 'BS') {
      return currentRate > 0 ? round2(receivedNum / currentRate) : 0;
    }
    return round2(receivedNum);
  }, [receivedNum, receivedCurrency, currentRate]);

  const mixtoBreakdown = useMemo(() => {
    const rate = currentRate > 0 ? currentRate : 0;
    const usdCash = Math.max(0, round2(numVe(mixtoAmounts.efectivo_usd)));
    const pmBs = Math.max(0, round2(numVe(mixtoAmounts.pago_movil)));
    const zelleUsd = Math.max(0, round2(numVe(mixtoAmounts.zelle)));
    const bsCash = Math.max(0, round2(numVe(mixtoAmounts.efectivo_bs)));
    const puntoBs = Math.max(0, round2(numVe(mixtoAmounts.punto)));

    const pmUsd = rate > 0 && pmBs > 0 ? round2(pmBs / rate) : 0;
    const bsCashUsd = rate > 0 && bsCash > 0 ? round2(bsCash / rate) : 0;
    const puntoUsd = rate > 0 && puntoBs > 0 ? round2(puntoBs / rate) : 0;

    const cleanRef = reference.trim();
    const splits = [];
    if (usdCash > 0) {
      splits.push({
        method: 'efectivo_usd',
        amountUsd: usdCash,
        amountBs: round2(usdCash * rate),
        ref: '',
      });
    }
    if (pmBs > 0) {
      splits.push({
        method: 'pago_movil',
        amountUsd: pmUsd,
        amountBs: pmBs,
        ref: cleanRef,
        ...(selectedPmAccount?.id ? { accountId: selectedPmAccount.id } : {}),
        ...(selectedPmAccount?.label ? { accountLabel: selectedPmAccount.label } : {}),
      });
    }
    if (zelleUsd > 0) {
      splits.push({
        method: 'zelle',
        amountUsd: zelleUsd,
        amountBs: round2(zelleUsd * rate),
        ref: cleanRef,
      });
    }
    if (bsCash > 0) {
      splits.push({
        method: 'efectivo_bs',
        amountUsd: bsCashUsd,
        amountBs: bsCash,
        ref: '',
      });
    }
    if (puntoBs > 0) {
      splits.push({
        method: 'punto',
        amountUsd: puntoUsd,
        amountBs: puntoBs,
        ref: cleanRef,
      });
    }

    const mixtoTotalUsd = round2(splits.reduce((acc, sp) => acc + Number(sp.amountUsd || 0), 0));
    const mixtoMissingUsd = round2(Math.max(0, totalUsd - mixtoTotalUsd));
    const mixtoChangeUsd = round2(Math.max(0, mixtoTotalUsd - totalUsd));

    return {
      splits,
      pmUsd,
      bsCashUsd,
      puntoUsd,
      mixtoTotalUsd,
      mixtoMissingUsd,
      mixtoChangeUsd,
    };
  }, [mixtoAmounts, currentRate, reference, totalUsd, selectedPmAccount]);

  const mixedChangeCurrency = changeCurrency ||
    (numVe(mixtoAmounts.efectivo_bs) > 0 && !(numVe(mixtoAmounts.efectivo_usd) > 0) ? 'BS' : 'USD');
  const receivedInBs = receivedCurrency === 'BS' && paymentMethod !== 'fiado' && paymentMethod !== 'mixto';
  const bsOverpayment = receivedInBs ? round2(Math.max(0, receivedNum - totalBs)) : 0;
  const changeUsd = useMemo(() => {
    if (paymentMethod === 'fiado') return 0;
    if (paymentMethod === 'mixto') return mixtoBreakdown.mixtoChangeUsd;
    if (receivedInBs) return currentRate > 0 ? round2(bsOverpayment / currentRate) : 0;
    if (receivedUsdEquivalent <= 0) return 0;
    return round2(Math.max(0, receivedUsdEquivalent - totalUsd));
  }, [paymentMethod, mixtoBreakdown.mixtoChangeUsd, receivedInBs, bsOverpayment, currentRate, receivedUsdEquivalent, totalUsd]);

  const changeBs = receivedInBs ? bsOverpayment : round2(changeUsd * currentRate);
  const cartCount = useMemo(() => cart.reduce((acc, i) => acc + i.qty, 0), [cart]);

  const handleQuickCreateCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    try {
      const created = await addCustomer({
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        cedula: newCustCedula.trim(),
      });
      if (created?.id) {
        setCustomerId(created.id);
      }
      setNewCustName('');
      setNewCustPhone('');
      setNewCustCedula('');
      setNewCustOpen(false);
    } catch (err) {
      setErrorMsg(String(err?.message || 'No se pudo registrar el cliente.'));
    }
  };

  const handlePosProofFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const nextPreview =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : '';
    setProofPreview((prev) => {
      if (prev) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          /* noop */
        }
      }
      return nextPreview;
    });

    setProofLoading(true);
    setProofPill({ tone: 'neutral', pillText: 'Leyendo capture...', detailText: '' });

    const expectedBs =
      paymentMethod === 'mixto' && numVe(mixtoAmounts.pago_movil) > 0
        ? round2(numVe(mixtoAmounts.pago_movil))
        : totalBs;

    let sha256Hash = '';
    try {
      sha256Hash = await computeFileSha256(file);
    } catch {
      sha256Hash = '';
    }
    setProofHash(sha256Hash);

    let ocrRes = null;
    try {
      ocrRes = await verifyPaymentProofClient({
        file,
        expectedBs: expectedBs > 0 ? expectedBs : undefined,
        pbToken: pb?.authStore?.token || '',
      });
      if (!sha256Hash && ocrRes?.sha256Hash) {
        sha256Hash = ocrRes.sha256Hash;
        setProofHash(sha256Hash);
      }
    } catch {
      ocrRes = null;
    }

    const detectedRef = String(
      ocrRes?.referenceNumber ?? ocrRes?.reference ?? ocrRes?.ref ?? '',
    ).trim();
    if (detectedRef && !reference.trim()) {
      setReference(detectedRef);
    }

    setProofMeta(
      ocrRes
        ? {
            status: ocrRes.status || 'manual_review',
            bank: ocrRes.bank || null,
            amountBs: ocrRes.amountBs ?? null,
            referenceNumber: detectedRef || null,
          }
        : null,
    );

    const dupCheck =
      typeof findDuplicateProof === 'function'
        ? findDuplicateProof({
            sha256Hash,
            reference: detectedRef || reference.trim(),
          })
        : null;

    setProofPill(buildOcrPillResult({ ocrRes, dupCheck, expectedBs, detectedRef }));
    setProofLoading(false);
  };

  const handleClearCart = () => {
    setCart([]);
    setDiscountUsd('');
    setDiscountMode('usd');
    clearPosProof();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(POS_DRAFT_STORAGE_KEY);
      }
    } catch {
      /* noop */
    }
  };

  const handleConfirmSale = async () => {
    setErrorMsg('');
    if (cart.length === 0) return;

    const selectedCustomer = customers.find((c) => c.id === customerId) || null;
    if (paymentMethod === 'fiado' && !selectedCustomer) {
      setErrorMsg('Para registrar una venta a credito (Fiado), selecciona o crea un cliente.');
      return;
    }

    if (paymentMethod === 'mixto' && mixtoBreakdown.mixtoTotalUsd <= 0) {
      setErrorMsg('Ingresa al menos un monto mayor a cero en el desglose de Pago Mixto.');
      return;
    }

    const paymentSplits = paymentMethod === 'mixto' ? mixtoBreakdown.splits : [];
    const finalReceivedUsd =
      paymentMethod === 'mixto' ? mixtoBreakdown.mixtoTotalUsd : receivedUsdEquivalent;

    const initialPaidUsd =
      paymentMethod === 'fiado'
        ? Math.min(totalUsd, Math.max(0, round2(numVe(fiadoAbonoUsd))))
        : totalUsd;

    const usesPagoMovil =
      paymentMethod === 'pago_movil' ||
      (paymentMethod === 'mixto' && numVe(mixtoAmounts.pago_movil) > 0);

    setSubmitting(true);
    try {
      const createdSale = await createSale({
        items: cart.map((item) => ({
          productId: item.productId,
          mode: item.mode,
          qty: item.qty,
          customUnitPriceUsd: round2(item.unitPriceUsd),
        })),
        customerId: selectedCustomer ? selectedCustomer.id : '',
        customerName: selectedCustomer ? selectedCustomer.name : 'Cliente de contado',
        customerPhone: selectedCustomer ? selectedCustomer.phone || '' : '',
        discountUsd: discountNum,
        ...(discountBs > 0 ? { discountBs } : {}),
        rateMode: normalizedRateMode,
        customRate: currentRate,
        paymentMethod,
        ...(usesPagoMovil && selectedPmAccount?.id
          ? { pagoMovilAccountId: selectedPmAccount.id }
          : {}),
        ...(usesPagoMovil && selectedPmAccount?.label
          ? { pagoMovilAccountLabel: selectedPmAccount.label }
          : {}),
        ...(usesPagoMovil && proofHash ? { paymentProofHash: proofHash } : {}),
        ...(usesPagoMovil && proofMeta ? { paymentProofMeta: proofMeta } : {}),
        paymentSplits,
        paymentRef: reference.trim(),
        receivedUsd: finalReceivedUsd,
        changeUsd,
        changeBs,
        ...(paymentMethod === 'mixto' && changeUsd > 0 ? { changeCurrency: mixedChangeCurrency } : {}),
        paidUsd: initialPaidUsd,
        notes: saleNote.trim(),
      });

      setCart([]);
      setDiscountUsd('');
      setDiscountMode('usd');
      setPagoMovilAccountId(activePagoMovilAccounts[0]?.id || '');
      setReference('');
      setMixtoAmounts(EMPTY_MIXTO_AMOUNTS);
      setChangeCurrency('');
      setReceivedInput('');
      setFiadoAbonoUsd('');
      setSaleNote('');
      clearPosProof();
      setMobileCartOpen(false);
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(POS_DRAFT_STORAGE_KEY);
        }
      } catch {
        /* noop */
      }
      setLastSale({
        ...createdSale,
        receivedUsd: finalReceivedUsd,
        changeUsd,
        changeBs,
      });
    } catch (err) {
      setErrorMsg(String(err?.message || 'No se pudo completar la venta.'));
    } finally {
      setSubmitting(false);
    }
  };

  const renderCartBody = () => (
    <>
      <div className="cart-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShoppingBag size={17} color="var(--accent)" />
          <strong style={{ fontSize: 15 }}>Ticket actual</strong>
          <span className="badge badge-dark mono">{cartCount}</span>
        </div>

        {cart.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={handleClearCart}
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 size={13} />
            <span>Vaciar</span>
          </button>
        )}
      </div>

      <div className="cart-scroll-body">
        <div className="cart-items-scroll">
          {cart.length === 0 ? (
            <div className="empty-state" style={{ padding: '26px 14px' }}>
              <ShoppingBag size={24} />
              <div style={{ fontSize: 13 }}>Toca + Unidad o + Caja en un producto para agregarlo.</div>
            </div>
          ) : (
            cart.map((item, idx) => {
              const lineTotal = round2(item.qty * Number(item.unitPriceUsd || 0));
              const prodObj = prodById.get(item.productId);
              const isCombo = isComboProduct(prodObj);
              const comboSummary = isCombo ? formatComboComponentsSummary(prodObj, prodById) : '';
              const registeredStock = isCombo
                ? computeComboEffectiveStock(prodObj, prodById)
                : Number(prodObj?.stockUnidades ?? item.maxStockUnits ?? 0);
              const reservedTotal = reservedUnitsByProduct[item.productId] || 0;
              const comboComponentOverflow =
                isCombo &&
                prodObj.comboItems.some((ci) => {
                  if (!ci?.productId) return false;
                  const comp = prodById.get(ci.productId);
                  const compStock = Math.max(0, Number(comp?.stockUnidades || 0));
                  return (demandedUnitsByProduct[ci.productId] || 0) > compStock;
                });
              const exceedsStock = isCombo
                ? reservedTotal > registeredStock || comboComponentOverflow
                : (demandedUnitsByProduct[item.productId] || reservedTotal) > registeredStock;

              return (
                <div key={`${item.productId}-${item.mode}-${idx}`} className="cart-item-row">
                  <div className="cart-item-top">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.25 }}>{item.name}</div>
                        {isCombo && <span className="badge badge-accent combo-badge">Combo</span>}
                      </div>
                      {isCombo && comboSummary ? (
                        <div className="combo-components-note">{comboSummary}</div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                          {item.mode === 'caja'
                            ? `Caja (x${item.unidadesPorCaja} uds) = ${item.qty * item.unidadesPorCaja} uds`
                            : 'Venta por unidad'}
                        </div>
                      )}
                      {exceedsStock && (
                        <div className="badge badge-warning" style={{ marginTop: 5, fontSize: 10.5 }}>
                          <AlertTriangle size={11} />
                          <span>
                            {isCombo
                              ? `Supera stock de armado (${registeredStock} combos)`
                              : `Supera stock registrado (${registeredStock} uds)`}
                          </span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => removeCartItem(idx)}
                      aria-label="Quitar item"
                      style={{ padding: 4, color: 'var(--ink-muted)' }}
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div className="cart-item-controls">
                    <div className="qty-stepper">
                      <button
                        type="button"
                        onClick={() => updateCartItemQty(idx, item.qty - 1)}
                        aria-label="Restar"
                      >
                        <Minus size={13} />
                      </button>
                      <span>{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateCartItemQty(idx, item.qty + 1)}
                        aria-label="Sumar"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    {item.unidadesPorCaja > 1 && (
                      <div style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden' }}>
                        <button
                          type="button"
                          onClick={() => updateCartItemMode(idx, 'unidad')}
                          style={{
                            border: 'none',
                            padding: '4px 7px',
                            fontSize: 11,
                            fontWeight: 600,
                            backgroundColor: item.mode === 'unidad' ? 'var(--sidebar)' : 'var(--surface)',
                            color: item.mode === 'unidad' ? '#FFF' : 'var(--ink-secondary)',
                          }}
                        >
                          Ud
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCartItemMode(idx, 'caja')}
                          style={{
                            border: 'none',
                            padding: '4px 7px',
                            fontSize: 11,
                            fontWeight: 600,
                            backgroundColor: item.mode === 'caja' ? 'var(--sidebar)' : 'var(--surface)',
                            color: item.mode === 'caja' ? '#FFF' : 'var(--ink-secondary)',
                          }}
                        >
                          Caja
                        </button>
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>$</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input input-sm mono"
                        style={{ width: 68, textAlign: 'right', padding: '4px 6px' }}
                        value={item.unitPriceUsd}
                        onChange={(e) => updateCartItemPrice(idx, e.target.value)}
                        title="Precio unitario eventual USD"
                      />
                    </div>

                    <div className="mono" style={{ fontWeight: 700, fontSize: 13.5, marginLeft: 'auto' }}>
                      {formatUsd(lineTotal)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="cart-footer">
        {errorMsg && (
          <div className="alert alert-danger" style={{ padding: '8px 10px', fontSize: 12 }}>
            <div className="alert-content">
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}

        {/* Tasa aplicada */}
        <div className="row-between" style={{ fontSize: 12.5 }}>
          <span style={{ color: 'var(--ink-secondary)', fontWeight: 600 }}>Tasa aplicada</span>
          <div style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 8, overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setRateMode && setRateMode('bcv')}
              style={{
                border: 'none',
                padding: '4px 9px',
                fontSize: 11.5,
                fontWeight: 600,
                backgroundColor: normalizedRateMode === 'bcv' ? 'var(--sidebar)' : 'var(--surface)',
                color: normalizedRateMode === 'bcv' ? '#FFF' : 'var(--ink-secondary)',
              }}
            >
              BCV ({bcvRate.toFixed(2)})
            </button>
            <button
              type="button"
              onClick={() => setRateMode && setRateMode('paralelo')}
              style={{
                border: 'none',
                padding: '4px 9px',
                fontSize: 11.5,
                fontWeight: 600,
                backgroundColor: normalizedRateMode === 'paralelo' ? 'var(--accent)' : 'var(--surface)',
                color: normalizedRateMode === 'paralelo' ? '#FFF' : 'var(--ink-secondary)',
              }}
            >
              USDT ({parallelRate.toFixed(2)})
            </button>
          </div>
        </div>

        {/* Cliente */}
        <div>
          <div className="row-between" style={{ marginBottom: 4 }}>
            <span className="field-label" style={{ margin: 0 }}>Cliente</span>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setNewCustOpen((v) => !v)}
              style={{ color: 'var(--accent)' }}
            >
              <UserPlus size={12} />
              <span>{newCustOpen ? 'Cancelar' : 'Nuevo'}</span>
            </button>
          </div>

          {newCustOpen ? (
            <form onSubmit={handleQuickCreateCustomer} className="stack-sm" style={{ padding: 8, border: '1px solid var(--border)', borderRadius: 8, backgroundColor: 'var(--surface)' }}>
              <input
                type="text"
                className="input input-sm"
                placeholder="Nombre del cliente"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                required
              />
              <input
                type="text"
                className="input input-sm mono"
                placeholder="Cedula / RIF (opcional)"
                value={newCustCedula}
                onChange={(e) => setNewCustCedula(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="tel"
                  className="input input-sm"
                  placeholder="Telefono (0414...)"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Guardar
                </button>
              </div>
            </form>
          ) : (
            <select
              className="select input-sm"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Cliente de contado</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Payment method & discount */}
        <div className="form-grid-2" style={{ gap: 8 }}>
          <div>
            <label className="field-label">Metodo de pago</label>
            <select
              className="select input-sm"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="row-between" style={{ marginBottom: 5, gap: 4 }}>
              <label className="field-label" style={{ margin: 0 }}>
                Descuento
              </label>
              <div className="discount-mode-group" role="group" aria-label="Modo de descuento">
                {[
                  { id: 'usd', label: '$' },
                  { id: 'pct', label: '%' },
                  { id: 'bs', label: 'Bs' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`discount-mode-btn ${discountMode === m.id ? 'active' : ''}`}
                    aria-pressed={discountMode === m.id}
                    onClick={() => {
                      if (m.id !== discountMode) setDiscountUsd('');
                      setDiscountMode(m.id);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              inputMode="decimal"
              className="input input-sm mono"
              placeholder={
                discountMode === 'pct' ? '0%' : discountMode === 'bs' ? '0.00 Bs' : '0.00'
              }
              value={discountUsd}
              onChange={(e) => setDiscountUsd(e.target.value)}
            />
          </div>
        </div>

        {subtotalUsd > 0 && (
          <div className="discount-presets" style={{ marginTop: -2 }}>
            <button
              type="button"
              onClick={() => {
                setDiscountMode('pct');
                setDiscountUsd('5');
              }}
            >
              5%
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscountMode('pct');
                setDiscountUsd('10');
              }}
            >
              10%
            </button>
            {roundBsDiscount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDiscountMode('bs');
                  setDiscountUsd(roundBsDiscount.toFixed(2));
                }}
                title={`Descontar ${formatBs(roundBsDiscount)}`}
              >
                Redondear Bs
              </button>
            )}
            {hasDiscount && (
              <button
                type="button"
                onClick={() => setDiscountUsd('')}
                title="Quitar descuento"
              >
                Sin desc.
              </button>
            )}
          </div>
        )}

        {(paymentMethod === 'pago_movil' || paymentMethod === 'mixto') &&
          activePagoMovilAccounts.length > 0 && (
            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 9,
                padding: '8px 10px',
                backgroundColor: 'var(--surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--ink-secondary)',
                }}
              >
                <Smartphone size={12} color="var(--accent)" />
                <span>Cuentas Pago Movil para el cliente</span>
              </div>
              {activePagoMovilAccounts.map((acc) => {
                const bankKey = `${acc.id}_bank`;
                const phoneKey = `${acc.id}_phone`;
                const cedulaKey = `${acc.id}_ci`;
                return (
                  <div
                    key={acc.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      fontSize: 11.5,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div className="mono" style={{ minWidth: 0 }}>
                        <strong>{acc.label}:</strong> {acc.phone} · CI {acc.cedula} · {acc.bank}
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-xs"
                        onClick={() => handleCopyPagoMovil(acc)}
                        style={{ flexShrink: 0 }}
                      >
                        {copiedPmId === acc.id ? <Check size={11} color="var(--success)" /> : <Copy size={11} />}
                        <span>{copiedPmId === acc.id ? 'Copiado' : 'Copiar'}</span>
                      </button>
                    </div>
                    <div className="pm-copy-chips">
                      {acc.bank && (
                        <button
                          type="button"
                          className={`pm-copy-chip ${copiedChipKey === bankKey ? 'copied' : ''}`}
                          onClick={() => handleCopyPmChip(bankKey, acc.bank)}
                        >
                          {copiedChipKey === bankKey ? <Check size={10} /> : <Copy size={10} />}
                          <span>Banco: {acc.bank}</span>
                        </button>
                      )}
                      {acc.phone && (
                        <button
                          type="button"
                          className={`pm-copy-chip ${copiedChipKey === phoneKey ? 'copied' : ''}`}
                          onClick={() => handleCopyPmChip(phoneKey, acc.phone)}
                        >
                          {copiedChipKey === phoneKey ? <Check size={10} /> : <Copy size={10} />}
                          <span>Tel: {acc.phone}</span>
                        </button>
                      )}
                      {acc.cedula && (
                        <button
                          type="button"
                          className={`pm-copy-chip ${copiedChipKey === cedulaKey ? 'copied' : ''}`}
                          onClick={() => handleCopyPmChip(cedulaKey, acc.cedula)}
                        >
                          {copiedChipKey === cedulaKey ? <Check size={10} /> : <Copy size={10} />}
                          <span>CI: {acc.cedula}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <div
                style={{
                  borderTop: '1px dashed var(--border)',
                  paddingTop: 6,
                  marginTop: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                  Cuenta receptora:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {activePagoMovilAccounts.map((acc) => {
                    const isSelected = selectedPmAccount?.id === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setPagoMovilAccountId(acc.id)}
                        aria-pressed={isSelected}
                        className={isSelected ? 'btn btn-primary btn-xs' : 'btn btn-outline btn-xs'}
                        style={{
                          flex: '1 1 auto',
                          justifyContent: 'center',
                          fontWeight: 700,
                        }}
                      >
                        {isSelected && <Check size={12} />}
                        <span>{acc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        {(paymentMethod === 'pago_movil' ||
          paymentMethod === 'zelle' ||
          paymentMethod === 'punto') && (
          <div>
            <label className="field-label">Referencia / Comprobante</label>
            <input
              type="text"
              className="input input-sm mono"
              placeholder="Ultimos 4-6 digitos"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
        )}

        {(paymentMethod === 'pago_movil' || paymentMethod === 'mixto') && (
          <div className="ocr-proof-box">
            <div className="ocr-proof-header">
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                Capture de Pago Movil (opcional)
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <label
                  className="btn btn-outline btn-xs"
                  style={{ cursor: proofLoading ? 'wait' : 'pointer' }}
                >
                  <Camera size={12} />
                  <span>{proofLoading ? 'Leyendo...' : 'Leer capture'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    style={{ display: 'none' }}
                    disabled={proofLoading}
                    onChange={handlePosProofFile}
                  />
                </label>
                {(proofPill || proofHash) && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={clearPosProof}
                    aria-label="Quitar capture"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
            {(proofPreview || proofPill) && (
              <div className="ocr-proof-preview">
                {proofPreview && (
                  <img src={proofPreview} alt="Capture Pago Movil" className="ocr-proof-thumb" />
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  {proofPill && (
                    <span
                      className={`ocr-status-pill ${proofPill.tone}`}
                      style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                      title={proofPill.pillText}
                    >
                      {proofPill.pillText}
                    </span>
                  )}
                  {proofPill?.detailText && (
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                      {proofPill.detailText}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {paymentMethod === 'mixto' && (
          <div className="splits-box">
            <div className="splits-box-header">
              <span>Desglose Pago Mixto</span>
              <span className="mono" style={{ color: 'var(--accent-hover)' }}>
                {formatUsd(mixtoBreakdown.mixtoTotalUsd)} / {formatUsd(totalUsd)}
              </span>
            </div>

            <div className="splits-grid">
              <div className="splits-field">
                <label className="splits-label" htmlFor="mixto-usd">
                  Efectivo USD ($)
                </label>
                <input
                  id="mixto-usd"
                  type="text"
                  inputMode="decimal"
                  className="input input-sm mono"
                  placeholder="0.00"
                  value={mixtoAmounts.efectivo_usd}
                  onChange={(e) =>
                    setMixtoAmounts((prev) => ({ ...prev, efectivo_usd: e.target.value }))
                  }
                />
              </div>

              <div className="splits-field">
                <label className="splits-label" htmlFor="mixto-zelle">
                  Zelle ($)
                </label>
                <input
                  id="mixto-zelle"
                  type="text"
                  inputMode="decimal"
                  className="input input-sm mono"
                  placeholder="0.00"
                  value={mixtoAmounts.zelle}
                  onChange={(e) =>
                    setMixtoAmounts((prev) => ({ ...prev, zelle: e.target.value }))
                  }
                />
              </div>

              <div className="splits-field">
                <label className="splits-label" htmlFor="mixto-pm">
                  Pago Movil (Bs)
                </label>
                <input
                  id="mixto-pm"
                  type="text"
                  inputMode="decimal"
                  className="input input-sm mono"
                  placeholder="0.00"
                  value={mixtoAmounts.pago_movil}
                  onChange={(e) =>
                    setMixtoAmounts((prev) => ({ ...prev, pago_movil: e.target.value }))
                  }
                />
                {mixtoBreakdown.pmUsd > 0 && (
                  <span className="splits-hint">{formatUsd(mixtoBreakdown.pmUsd)}</span>
                )}
              </div>

              <div className="splits-field">
                <label className="splits-label" htmlFor="mixto-bs">
                  Efectivo Bs (Bs)
                </label>
                <input
                  id="mixto-bs"
                  type="text"
                  inputMode="decimal"
                  className="input input-sm mono"
                  placeholder="0.00"
                  value={mixtoAmounts.efectivo_bs}
                  onChange={(e) =>
                    setMixtoAmounts((prev) => ({ ...prev, efectivo_bs: e.target.value }))
                  }
                />
                {mixtoBreakdown.bsCashUsd > 0 && (
                  <span className="splits-hint">{formatUsd(mixtoBreakdown.bsCashUsd)}</span>
                )}
              </div>

              <div className="splits-field">
                <label className="splits-label" htmlFor="mixto-punto">
                  Punto (Bs)
                </label>
                <input
                  id="mixto-punto"
                  type="text"
                  inputMode="decimal"
                  className="input input-sm mono"
                  placeholder="0.00"
                  value={mixtoAmounts.punto}
                  onChange={(e) =>
                    setMixtoAmounts((prev) => ({ ...prev, punto: e.target.value }))
                  }
                />
                {mixtoBreakdown.puntoUsd > 0 && (
                  <span className="splits-hint">{formatUsd(mixtoBreakdown.puntoUsd)}</span>
                )}
              </div>

              <div className="splits-field">
                <label className="splits-label" htmlFor="mixto-ref">
                  Referencia Pago Movil / Zelle
                </label>
                <input
                  id="mixto-ref"
                  type="text"
                  className="input input-sm mono"
                  placeholder="Ultimos digitos"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>
            </div>

            <div className="splits-summary">
              <div className="row-between">
                <span style={{ color: 'var(--ink-secondary)' }}>Cubierto total</span>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {formatUsd(mixtoBreakdown.mixtoTotalUsd)}
                </span>
              </div>
              {mixtoBreakdown.mixtoMissingUsd > 0 ? (
                <div className="row-between" style={{ color: 'var(--warning)', fontWeight: 700 }}>
                  <span>Falta por cubrir</span>
                  <span className="mono">
                    {formatUsd(mixtoBreakdown.mixtoMissingUsd)} /{' '}
                    {formatBs(round2(mixtoBreakdown.mixtoMissingUsd * currentRate))}
                  </span>
                </div>
              ) : mixtoBreakdown.mixtoChangeUsd > 0 ? (
                <div className="row-between" style={{ color: 'var(--success)', fontWeight: 700 }}>
                  <select className="select input-sm" style={{ width: 'auto' }}
                    aria-label="Moneda del vuelto" value={mixedChangeCurrency}
                    onChange={(e) => setChangeCurrency(e.target.value)}>
                    <option value="USD">Vuelto en USD</option>
                    <option value="BS">Vuelto en Bs</option>
                  </select>
                  <span className="mono">
                    {formatUsd(mixtoBreakdown.mixtoChangeUsd)} /{' '}
                    {formatBs(round2(mixtoBreakdown.mixtoChangeUsd * currentRate))}
                  </span>
                </div>
              ) : mixtoBreakdown.mixtoTotalUsd > 0 ? (
                <div className="row-between" style={{ color: 'var(--success)', fontWeight: 700 }}>
                  <span>Estado</span>
                  <span>Monto completo cubierto</span>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {paymentMethod === 'fiado' ? (
          <div>
            <label className="field-label">Abono inicial opcional ($)</label>
            <input
              type="text"
              inputMode="decimal"
              className="input input-sm mono"
              placeholder="0.00"
              value={fiadoAbonoUsd}
              onChange={(e) => setFiadoAbonoUsd(e.target.value)}
            />
          </div>
        ) : paymentMethod !== 'mixto' ? (
          <div>
            <div className="row-between" style={{ marginBottom: 4 }}>
              <label className="field-label" style={{ margin: 0 }}>Monto recibido (vuelto)</label>
              <button
                type="button"
                className="btn btn-ghost btn-xs mono"
                onClick={() => setReceivedCurrency((c) => (c === 'USD' ? 'BS' : 'USD'))}
              >
                <ArrowUpDown size={11} />
                <span>{receivedCurrency}</span>
              </button>
            </div>
            <input
              type="text"
              inputMode="decimal"
              className="input input-sm mono"
              placeholder={`Ej. ${receivedCurrency === 'USD' ? totalUsd.toFixed(2) : totalBs.toFixed(2)}`}
              value={receivedInput}
              onChange={(e) => setReceivedInput(e.target.value)}
            />
          </div>
        ) : null}

        <input
          type="text"
          className="input input-sm"
          placeholder="Nota opcional de venta..."
          value={saleNote}
          onChange={(e) => setSaleNote(e.target.value)}
        />

        {/* Totals */}
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '10px 12px',
          }}
        >
          {hasDiscount && (
            <>
              <div className="row-between" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                <span>Subtotal</span>
                <span className="mono">{formatUsd(subtotalUsd)}</span>
              </div>
              <div className="row-between" style={{ fontSize: 12, color: 'var(--success)', marginBottom: 2 }}>
                <span>
                  Descuento
                  {discountMode === 'pct' && ` (${Math.min(100, Math.max(0, numVe(discountUsd)))}%)`}
                </span>
                <span className="mono">-{discountBs > 0 ? formatBs(discountBs) : formatUsd(discountNum)}</span>
              </div>
            </>
          )}
          <div className="row-between">
            <span style={{ fontWeight: 700, fontSize: 14 }}>Total a cobrar</span>
            <span className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--ink)' }}>
              {formatUsd(totalUsd)}
            </span>
          </div>
          <div className="row-between" style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
            <span>Equivalente en Bs</span>
            <span className="mono" style={{ fontWeight: 700 }}>
              {formatBs(totalBs)}
            </span>
          </div>
          {(changeUsd > 0 || changeBs > 0) && (
            <div
              className="row-between"
              style={{
                marginTop: 6,
                paddingTop: 6,
                borderTop: '1px dashed var(--border-strong)',
                color: 'var(--success)',
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              <span>Vuelto</span>
              <span className="mono">
                {formatUsd(changeUsd)} / {formatBs(changeBs)}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%', padding: '12px 16px', fontSize: 14.5 }}
          disabled={cart.length === 0 || submitting}
          onClick={handleConfirmSale}
        >
          <Check size={17} />
          <span>
            {submitting
              ? 'Registrando...'
              : paymentMethod === 'fiado'
                ? `Registrar Fiado (${formatUsd(totalUsd)})`
                : `Cobrar ${formatUsd(totalUsd)}`}
          </span>
        </button>
        </div>
      </div>
    </>
  );

  return (
    <div>
      {zeroPriceCount > 0 && (
        <div className="alert alert-warning" style={{ marginBottom: 14 }}>
          <div className="alert-content">
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>{zeroPriceCount} productos sin precio ($0.00).</strong>{' '}
              <span>
                {canEditPrice
                  ? 'Puedes asignarles precio aquí o editar el catálogo en Inventario.'
                  : 'Pide al administrador que asigne los precios en Inventario.'}
              </span>
            </div>
          </div>
          <div className="row-gap" style={{ flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => setOnlyZeroPrice((v) => !v)}
            >
              {onlyZeroPrice ? 'Ver todos' : 'Filtrar $0'}
            </button>
            {typeof onGoInventory === 'function' && (
              <button
                type="button"
                className="btn btn-dark btn-xs"
                onClick={onGoInventory}
              >
                Ir a Inventario
              </button>
            )}
          </div>
        </div>
      )}

      <div className="pos-layout">
        {/* Left Catalog Column */}
        <div className="pos-catalog-col">
          <div className="row-gap">
            <div className="search-box">
              <Search size={16} className="search-box-icon" />
              <input
                type="text"
                className="input"
                placeholder="Buscar producto, codigo o marca..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setQuery('')}
                  aria-label="Limpiar busqueda"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="pills-row">
            <button
              type="button"
              className={`pill accent ${selectedCategory === 'Todas' && !onlyZeroPrice ? 'active' : ''}`}
              onClick={() => {
                setSelectedCategory('Todas');
                setOnlyZeroPrice(false);
              }}
            >
              Todas ({activeProducts.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`pill ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="empty-state">
              <Package size={28} />
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                No se encontraron productos
              </div>
              <div style={{ fontSize: 13 }}>
                Prueba limpiando el buscador o cambiando la categoria.
              </div>
            </div>
          ) : (
            <div className="pos-grid">
              {filteredProducts.map((p) => {
                const isCombo = isComboProduct(p);
                const comboSummary = isCombo ? formatComboComponentsSummary(p, prodById) : '';
                const stock = computeComboEffectiveStock(p, prodById);
                const minStock = Number(p.stockMinimo ?? 5);
                const unitsPerBox = isCombo ? 1 : Math.max(1, Number(p.unidadesPorCaja || 1));
                const fullBoxes = Math.floor(stock / unitsPerBox);
                const unitPrice = Number(p.precioUnidadUsd || 0);
                const boxPrice =
                  Number(p.precioCajaUsd || 0) > 0
                    ? Number(p.precioCajaUsd)
                    : round2(unitPrice * unitsPerBox);
                const draft = canEditPrice && priceDrafts[p.id];
                const isLow = stock > 0 && stock <= minStock;
                const isZero = stock <= 0;
                const reservedCount = reservedUnitsByProduct[p.id] || 0;

                return (
                  <article
                    key={p.id}
                    className={`product-card ${isZero ? 'out-of-stock' : ''} ${reservedCount > 0 ? 'in-cart' : ''}`}
                  >
                    <div
                      className="product-thumb-wrap"
                      onClick={() => {
                        if (unitPrice <= 0 && !draft) openInlinePriceEditor(p);
                      }}
                      style={{ cursor: canEditPrice && unitPrice <= 0 ? 'pointer' : 'default' }}
                    >
                      {p.foto ? (
                        <img
                          src={p.foto}
                          alt={p.name}
                          className="product-thumb"
                          loading="lazy"
                        />
                      ) : (
                        <div className="product-thumb-fallback">
                          <Package size={28} />
                        </div>
                      )}

                      {reservedCount > 0 && (
                        <span className="pos-card-in-cart">En ticket: {reservedCount}</span>
                      )}

                      <span
                        className={`product-stock-chip ${isZero ? 'zero' : isLow ? 'low' : ''}`}
                      >
                        {isCombo
                          ? `${stock} combos`
                          : `${stock} uds${unitsPerBox > 1 ? ` · ${fullBoxes} cj` : ''}`}
                      </span>
                    </div>

                    <div className="product-body">
                      <div>
                        {isCombo && (
                          <div style={{ marginBottom: 4 }}>
                            <span className="badge badge-accent combo-badge">Combo</span>
                          </div>
                        )}
                        <h3 className="product-title" title={p.name || p.nombre}>
                          {p.name || p.nombre}
                        </h3>
                        {(p.brand || p.sku) && (
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }} className="truncate">
                            {[p.brand, p.sku].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {isCombo && comboSummary && (
                          <div className="combo-components-note" title={comboSummary}>
                            {comboSummary}
                          </div>
                        )}
                      </div>

                      {(p.cantidadCajaTexto || p.tirosPorUnidad || p.calibre) && (
                        <div className="product-meta-row">
                          {p.cantidadCajaTexto && (
                            <span className="badge">{p.cantidadCajaTexto}</span>
                          )}
                          {p.tirosPorUnidad && (
                            <span className="badge">{p.tirosPorUnidad} tiros</span>
                          )}
                          {p.calibre && <span className="badge">{p.calibre}</span>}
                        </div>
                      )}

                      {draft ? (
                        <div className="inline-price-editor">
                          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--warning)' }}>
                            Fijar precio rapido (USD)
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: unitsPerBox > 1 ? '1fr 1fr' : '1fr', gap: 6 }}>
                            <input
                              type="text"
                              inputMode="decimal"
                              className="input input-sm mono"
                              placeholder="Precio Ud $"
                              value={draft.unit}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...prev[p.id], unit: e.target.value },
                                }))
                              }
                            />
                            {unitsPerBox > 1 && (
                              <input
                                type="text"
                                inputMode="decimal"
                                className="input input-sm mono"
                                placeholder="Caja $"
                                value={draft.box}
                                onChange={(e) =>
                                  setPriceDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], box: e.target.value },
                                  }))
                                }
                              />
                            )}
                          </div>
                          <div className="row-gap">
                            <button
                              type="button"
                              className="btn btn-primary btn-xs"
                              style={{ flex: 1 }}
                              disabled={savingPriceId === p.id}
                              onClick={() => handleSaveInlinePrice(p)}
                            >
                              {savingPriceId === p.id ? 'Guardando...' : 'Guardar'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-xs"
                              onClick={() => closeInlinePriceEditor(p.id)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="product-price-block">
                            {unitPrice > 0 ? (
                              <div>
                                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink)' }}>
                                  {formatUsd(unitPrice)}
                                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-muted)' }}>
                                    {' '}/ ud
                                  </span>
                                </div>
                                <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                  {formatBs(unitPrice * currentRate)}
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="badge badge-warning"
                                disabled={!canEditPrice}
                                style={{ border: '1px solid var(--warning-border)' }}
                                onClick={() => openInlinePriceEditor(p)}
                              >
                                <DollarSign size={11} />
                                <span>Sin precio ($0)</span>
                              </button>
                            )}

                            {unitsPerBox > 1 && unitPrice > 0 && (
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                                  Caja x{unitsPerBox}
                                </div>
                                <div className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent-hover)' }}>
                                  {formatUsd(boxPrice)}
                                </div>
                              </div>
                            )}
                          </div>

                          {unitPrice <= 0 ? (
                            <button
                              type="button"
                              className="btn btn-soft-accent btn-sm"
                              style={{ width: '100%' }}
                              disabled={!canEditPrice}
                              onClick={() => openInlinePriceEditor(p)}
                            >
                              <DollarSign size={14} />
                              <span>{canEditPrice ? 'Poner precio' : 'Sin precio'}</span>
                            </button>
                          ) : (
                            <div className="stack-sm" style={{ gap: 6 }}>
                              <div
                                className={`product-actions-row ${unitsPerBox > 1 ? 'dual' : ''}`}
                              >
                                <button
                                  type="button"
                                  className="btn btn-dark btn-sm"
                                  onClick={() => addToCart(p, 'unidad', 1)}
                                >
                                  <Plus size={14} />
                                  <span>Unidad</span>
                                </button>
                                {unitsPerBox > 1 && (
                                  <button
                                    type="button"
                                    className="btn btn-soft-accent btn-sm"
                                    onClick={() => addToCart(p, 'caja', 1)}
                                  >
                                    <Plus size={14} />
                                    <span>
                                      Caja <span className="btn-box-count">(x{unitsPerBox})</span>
                                    </span>
                                  </button>
                                )}
                              </div>
                              <div className="pos-quick-qty">
                                {[2, 3, 5].map((q) => (
                                  <button
                                    key={q}
                                    type="button"
                                    className="pos-quick-btn"
                                    onClick={() => addToCart(p, 'unidad', q)}
                                    title={`Agregar ${q} unidades al ticket`}
                                  >
                                    +{q}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Right Cart Panel */}
        <aside className="pos-cart-panel" aria-label="Carrito de ventas">
          {renderCartBody()}
        </aside>
      </div>

      {/* Mobile Floating Cart Button */}
      {cartCount > 0 && (
        <button
          type="button"
          className="pos-fab-cart"
          onClick={() => setMobileCartOpen(true)}
        >
          <ShoppingBag size={18} />
          <span>Ticket ({cartCount})</span>
          <span className="mono pos-fab-total">{formatUsd(totalUsd)}</span>
        </button>
      )}

      {/* Mobile Cart Sheet Modal */}
      {mobileCartOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileCartOpen(false);
          }}
        >
          <div className="modal-panel pos-mobile-cart-modal">
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '8px 12px 0' }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setMobileCartOpen(false)}
                aria-label="Cerrar ticket"
              >
                <X size={16} />
              </button>
            </div>
            {renderCartBody()}
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {lastSale && <ReceiptModal sale={lastSale} onClose={() => setLastSale(null)} />}
    </div>
  );
}
