import { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd, round2 } from '../lib/rates.js';
import ReceiptModal from '../components/ReceiptModal.jsx';

const PAYMENT_METHODS = [
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'pago_movil', label: 'Pago Movil' },
  { id: 'efectivo_bs', label: 'Efectivo Bs' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'punto', label: 'Punto' },
  { id: 'mixto', label: 'Mixto' },
  { id: 'fiado', label: 'Fiado' },
];

export default function PosView({ onGoInventory }) {
  const {
    products = [],
    categories: storeCategories = [],
    customers = [],
    settings = {},
    activeRate = 0,
    rateMode = 'bcv',
    setRateMode,
    updateProduct,
    addCustomer,
    createSale,
  } = useStore();

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [onlyZeroPrice, setOnlyZeroPrice] = useState(false);

  // Inline quick price editor state: { [productId]: { unit: string, box: string } }
  const [priceDrafts, setPriceDrafts] = useState({});
  const [savingPriceId, setSavingPriceId] = useState(null);

  // Cart & Checkout state
  const [cart, setCart] = useState([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [newCustOpen, setNewCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  const [discountUsd, setDiscountUsd] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('efectivo_usd');
  const [reference, setReference] = useState('');
  const [receivedInput, setReceivedInput] = useState('');
  const [receivedCurrency, setReceivedCurrency] = useState('USD');
  const [fiadoAbonoUsd, setFiadoAbonoUsd] = useState('');
  const [saleNote, setSaleNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastSale, setLastSale] = useState(null);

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
    const q = query.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const cat = p?.category || p?.categoria;
      const name = p?.name || p?.nombre || '';
      if (onlyZeroPrice && Number(p?.precioUnidadUsd || 0) > 0) return false;
      if (selectedCategory !== 'Todas' && cat !== selectedCategory) return false;
      if (!q) return true;
      const haystack = [name, p?.sku, p?.brand, cat, p?.calibre]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeProducts, query, selectedCategory, onlyZeroPrice]);

  // Calculate total units already reserved in cart per productId
  const reservedUnitsByProduct = useMemo(() => {
    const map = {};
    for (const item of cart) {
      const mult = item.mode === 'caja' ? Number(item.unidadesPorCaja || 1) : 1;
      map[item.productId] = (map[item.productId] || 0) + item.qty * mult;
    }
    return map;
  }, [cart]);

  const openInlinePriceEditor = (product) => {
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
    if (!draft) return;
    const unitPrice = round2(Number(draft.unit || 0));
    const unitsPerBox = Math.max(1, Number(product.unidadesPorCaja || 1));
    let boxPrice = round2(Number(draft.box || 0));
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

  const addToCart = (product, mode = 'unidad') => {
    setErrorMsg('');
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

    const stockUnits = Number(product.stockUnidades || 0);
    const deltaUnits = mode === 'caja' ? unitsPerBox : 1;
    const currentReserved = reservedUnitsByProduct[product.id] || 0;

    if (currentReserved + deltaUnits > stockUnits) {
      setErrorMsg(
        `Stock insuficiente para "${product.name}". Disponible: ${stockUnits} uds.`,
      );
      return;
    }

    const chosenPrice = mode === 'caja' ? boxPrice : unitPrice;
    const prodName = product.name || product.nombre || 'Producto';

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.mode === mode);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, qty: item.qty + 1 } : item));
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: prodName,
          mode,
          qty: 1,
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

    const target = cart[index];
    if (!target) return;
    const product = products.find((p) => p.id === target.productId);
    const maxStock = Number(product?.stockUnidades ?? target.maxStockUnits ?? 0);

    let otherUnits = 0;
    cart.forEach((item, i) => {
      if (i !== index && item.productId === target.productId) {
        otherUnits += item.qty * (item.mode === 'caja' ? item.unidadesPorCaja : 1);
      }
    });
    const nextUnits = nextQty * (target.mode === 'caja' ? target.unidadesPorCaja : 1);
    if (otherUnits + nextUnits > maxStock) {
      setErrorMsg(`Stock maximo alcanzado para "${target.name}" (${maxStock} uds).`);
      return;
    }

    setCart((prev) => prev.map((item, i) => (i === index ? { ...item, qty: nextQty } : item)));
  };

  const updateCartItemMode = (index, nextMode) => {
    setErrorMsg('');
    const target = cart[index];
    if (!target || target.mode === nextMode) return;
    const product = products.find((p) => p.id === target.productId);
    const maxStock = Number(product?.stockUnidades ?? target.maxStockUnits ?? 0);

    let otherUnits = 0;
    cart.forEach((item, i) => {
      if (i !== index && item.productId === target.productId) {
        otherUnits += item.qty * (item.mode === 'caja' ? item.unidadesPorCaja : 1);
      }
    });
    const nextUnits = target.qty * (nextMode === 'caja' ? target.unidadesPorCaja : 1);
    if (otherUnits + nextUnits > maxStock) {
      setErrorMsg(
        `No hay stock suficiente para cambiar a cajas (${otherUnits + nextUnits} uds requeridas, ${maxStock} disponibles).`,
      );
      return;
    }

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
    const parsed = Math.max(0, Number(val || 0));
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
  const discountNum = Math.min(subtotalUsd, Math.max(0, round2(Number(discountUsd || 0))));
  const totalUsd = round2(Math.max(0, subtotalUsd - discountNum));
  const totalBs = round2(totalUsd * currentRate);

  const receivedNum = Math.max(0, Number(receivedInput || 0));
  const receivedUsdEquivalent = useMemo(() => {
    if (receivedNum <= 0) return 0;
    if (receivedCurrency === 'BS') {
      return currentRate > 0 ? round2(receivedNum / currentRate) : 0;
    }
    return round2(receivedNum);
  }, [receivedNum, receivedCurrency, currentRate]);

  const changeUsd = useMemo(() => {
    if (paymentMethod === 'fiado' || receivedUsdEquivalent <= 0) return 0;
    return round2(Math.max(0, receivedUsdEquivalent - totalUsd));
  }, [paymentMethod, receivedUsdEquivalent, totalUsd]);

  const changeBs = round2(changeUsd * currentRate);
  const cartCount = useMemo(() => cart.reduce((acc, i) => acc + i.qty, 0), [cart]);

  const handleQuickCreateCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    try {
      const created = await addCustomer({
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
      });
      if (created?.id) {
        setCustomerId(created.id);
      }
      setNewCustName('');
      setNewCustPhone('');
      setNewCustOpen(false);
    } catch (err) {
      setErrorMsg(String(err?.message || 'No se pudo registrar el cliente.'));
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

    const initialPaidUsd =
      paymentMethod === 'fiado'
        ? Math.min(totalUsd, Math.max(0, round2(Number(fiadoAbonoUsd || 0))))
        : totalUsd;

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
        rateMode: normalizedRateMode,
        customRate: currentRate,
        paymentMethod,
        paymentRef: reference.trim(),
        paidUsd: initialPaidUsd,
        notes: saleNote.trim(),
      });

      setCart([]);
      setDiscountUsd('');
      setReference('');
      setReceivedInput('');
      setFiadoAbonoUsd('');
      setSaleNote('');
      setMobileCartOpen(false);
      setLastSale({
        ...createdSale,
        receivedUsd: receivedUsdEquivalent,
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
            onClick={() => setCart([])}
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 size={13} />
            <span>Vaciar</span>
          </button>
        )}
      </div>

      <div className="cart-items-scroll">
        {cart.length === 0 ? (
          <div className="empty-state" style={{ padding: '26px 14px' }}>
            <ShoppingBag size={24} />
            <div style={{ fontSize: 13 }}>Toca + Unidad o + Caja en un producto para agregarlo.</div>
          </div>
        ) : (
          cart.map((item, idx) => {
            const lineTotal = round2(item.qty * Number(item.unitPriceUsd || 0));
            return (
              <div key={`${item.productId}-${item.mode}-${idx}`} className="cart-item-row">
                <div className="cart-item-top">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.25 }}>{item.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {item.mode === 'caja'
                        ? `Caja (x${item.unidadesPorCaja} uds) = ${item.qty * item.unidadesPorCaja} uds`
                        : 'Venta por unidad'}
                    </div>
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
            <label className="field-label">Descuento ($)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="input input-sm mono"
              placeholder="0.00"
              value={discountUsd}
              onChange={(e) => setDiscountUsd(e.target.value)}
            />
          </div>
        </div>

        {(paymentMethod === 'pago_movil' ||
          paymentMethod === 'zelle' ||
          paymentMethod === 'punto' ||
          paymentMethod === 'mixto') && (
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

        {paymentMethod === 'fiado' ? (
          <div>
            <label className="field-label">Abono inicial opcional ($)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="input input-sm mono"
              placeholder="0.00"
              value={fiadoAbonoUsd}
              onChange={(e) => setFiadoAbonoUsd(e.target.value)}
            />
          </div>
        ) : (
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
              type="number"
              min="0"
              step="0.01"
              className="input input-sm mono"
              placeholder={`Ej. ${receivedCurrency === 'USD' ? totalUsd.toFixed(2) : totalBs.toFixed(2)}`}
              value={receivedInput}
              onChange={(e) => setReceivedInput(e.target.value)}
            />
          </div>
        )}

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
          {discountNum > 0 && (
            <div className="row-between" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              <span>Subtotal</span>
              <span className="mono">{formatUsd(subtotalUsd)}</span>
            </div>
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
          {changeUsd > 0 && (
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
                Puedes asignarles precio directo en su tarjeta o editar todo el catalogo en tabla.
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
                const stock = Number(p.stockUnidades || 0);
                const minStock = Number(p.stockMinimo || 5);
                const unitsPerBox = Math.max(1, Number(p.unidadesPorCaja || 1));
                const fullBoxes = Math.floor(stock / unitsPerBox);
                const unitPrice = Number(p.precioUnidadUsd || 0);
                const boxPrice =
                  Number(p.precioCajaUsd || 0) > 0
                    ? Number(p.precioCajaUsd)
                    : round2(unitPrice * unitsPerBox);
                const draft = priceDrafts[p.id];
                const isLow = stock > 0 && stock <= minStock;
                const isZero = stock <= 0;

                return (
                  <article
                    key={p.id}
                    className={`product-card ${isZero ? 'out-of-stock' : ''}`}
                  >
                    <div
                      className="product-thumb-wrap"
                      onClick={() => {
                        if (unitPrice <= 0 && !draft) openInlinePriceEditor(p);
                      }}
                      style={{ cursor: unitPrice <= 0 ? 'pointer' : 'default' }}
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

                      <span
                        className={`product-stock-chip ${isZero ? 'zero' : isLow ? 'low' : ''}`}
                      >
                        {stock} uds{unitsPerBox > 1 ? ` · ${fullBoxes} cj` : ''}
                      </span>
                    </div>

                    <div className="product-body">
                      <div>
                        <h3 className="product-title" title={p.name || p.nombre}>
                          {p.name || p.nombre}
                        </h3>
                        {(p.brand || p.sku) && (
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }} className="truncate">
                            {[p.brand, p.sku].filter(Boolean).join(' · ')}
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
                              type="number"
                              min="0"
                              step="0.01"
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
                                type="number"
                                min="0"
                                step="0.01"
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
                              onClick={() => openInlinePriceEditor(p)}
                            >
                              <DollarSign size={14} />
                              <span>Poner precio</span>
                            </button>
                          ) : (
                            <div
                              className={`product-actions-row ${unitsPerBox > 1 ? 'dual' : ''}`}
                            >
                              <button
                                type="button"
                                className="btn btn-dark btn-sm"
                                disabled={stock <= 0}
                                onClick={() => addToCart(p, 'unidad')}
                              >
                                <Plus size={14} />
                                <span>Unidad</span>
                              </button>
                              {unitsPerBox > 1 && (
                                <button
                                  type="button"
                                  className="btn btn-soft-accent btn-sm"
                                  disabled={stock < unitsPerBox}
                                  onClick={() => addToCart(p, 'caja')}
                                >
                                  <Plus size={14} />
                                  <span>Caja (x{unitsPerBox})</span>
                                </button>
                              )}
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
          <span className="mono">{formatUsd(totalUsd)}</span>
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
          <div className="modal-panel" style={{ maxHeight: '92vh' }}>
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
