import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  Plus,
  Download,
  Package,
  LayoutGrid,
  Table2,
  Edit3,
  Trash2,
  ArrowUpDown,
  AlertTriangle,
  Camera,
  Check,
  DollarSign,
  Lock,
  History,
  RefreshCw,
} from 'lucide-react';
import ComboBuilder from '../components/ComboBuilder.jsx';
import KardexModal from '../components/KardexModal.jsx';
import { comboTotals, computeComboEffectiveStock, formatComboComponentsSummary } from '../lib/combos.js';
import { useStore } from '../context/StoreContext.jsx';
import { formatBs, formatUsd, round2, parseVeNumber } from '../lib/rates.js';
import { exportCatalogExcel } from '../lib/exportExcel.js';
import { matchesSearchQuery } from '../lib/search.js';
import { can, ACTIONS } from '../lib/permissions.js';

function numVe(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseVeNumber(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function compressImage(file, maxSize = 720, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            resolve({ blob, dataUrl });
          },
          'image/jpeg',
          quality,
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

function emptyProductForm(defaultCategory = 'Otro') {
  return {
    name: '',
    isCombo: false,
    comboItems: [],
    sku: '',
    brand: '',
    category: defaultCategory,
    cantidadCajaTexto: '',
    unidadesPorCaja: 1,
    tirosPorUnidad: '',
    calibre: '',
    costoCajaUsd: 0,
    precioUnidadUsd: 0,
    precioCajaUsd: 0,
    stockUnidades: 0,
    stockMinimo: 4,
    notasEmpaque: '',
    foto: '',
  };
}

export default function InventoryView() {
  const {
    products = [],
    movements = [],
    sales = [],
    categories: storeCategories = [],
    settings = {},
    activeRate = 0,
    rateMode = 'bcv',
    refreshBcvRate,
    role,
    isDemo,
    addProduct,
    updateProduct,
    deleteProduct,
    adjustStock,
    uploadProductMedia,
  } = useStore();

  const canExportExcel = can(role, ACTIONS.EXPORT_EXCEL, { isDemo });
  const canViewCost = can(role, ACTIONS.INVENTORY_COST, { isDemo });
  const canEditPrice = can(role, ACTIONS.INVENTORY_EDIT_PRICE, { isDemo });

  const [kardexProductId, setKardexProductId] = useState(null);
  const [viewMode, setViewMode] = useState('cards');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [filterLowStock, setFilterLowStock] = useState(false);
  const [filterZeroPrice, setFilterZeroPrice] = useState(false);

  // Quick-edit drafts for table & mobile card mode: { [id]: { costoCajaUsd, precioUnidadUsd, precioCajaUsd, stockUnidades } }
  const [tableDrafts, setTableDrafts] = useState({});
  const [quickEditCards, setQuickEditCards] = useState({});
  const [savedRowId, setSavedRowId] = useState(null);

  // Detail modal (create or edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => emptyProductForm(storeCategories[0] || 'Otro'));
  const [savingModal, setSavingModal] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [refreshingRates, setRefreshingRates] = useState(false);

  // Stock adjustment modal
  const [stockModalProduct, setStockModalProduct] = useState(null);
  const [adjustDirection, setAdjustDirection] = useState('entrada');
  const [adjustUnitType, setAdjustUnitType] = useState('caja');
  const [adjustAmount, setAdjustAmount] = useState('1');
  const [adjustReason, setAdjustReason] = useState('Compra / reposicion');
  const [savingStock, setSavingStock] = useState(false);

  const [statusBanner, setStatusBanner] = useState('');

  const activeProducts = useMemo(
    () => products.filter((p) => p?.activo !== false),
    [products],
  );

  const productsById = useMemo(() => new Map(activeProducts.map((p) => [p.id, p])), [activeProducts]);
  const stockById = useMemo(() => new Map(activeProducts.map(
    (p) => [p.id, computeComboEffectiveStock(p, productsById)],
  )), [activeProducts, productsById]);

  const categories = useMemo(() => {
    if (Array.isArray(storeCategories) && storeCategories.length > 0) return storeCategories;
    const set = new Set();
    activeProducts.forEach((p) => {
      const cat = p?.category || p?.categoria;
      if (cat) set.add(cat);
    });
    return Array.from(set);
  }, [storeCategories, activeProducts]);

  // Keep table drafts synced with products when products list reloads
  useEffect(() => {
    const next = {};
    for (const p of activeProducts) {
      next[p.id] = {
        costoCajaUsd: canViewCost ? String(Number(p.costoCajaUsd || 0)) : '0',
        precioUnidadUsd: String(Number(p.precioUnidadUsd || 0)),
        precioCajaUsd: String(Number(p.precioCajaUsd || 0)),
        stockUnidades: String(Number(p.stockUnidades || 0)),
      };
    }
    setTableDrafts(next);
  }, [activeProducts, canViewCost]);

  const lowStockCount = useMemo(
    () => activeProducts.filter((p) => stockById.get(p.id) <= Number(p.stockMinimo ?? 5)).length,
    [activeProducts, stockById],
  );
  const zeroPriceCount = useMemo(
    () => activeProducts.filter((p) => Number(p.precioUnidadUsd || 0) <= 0).length,
    [activeProducts],
  );

  const filteredProducts = useMemo(() => {
    const hasQuery = Boolean(String(deferredQuery || '').trim());
    return activeProducts.filter((p) => {
      const cat = p.category || p.categoria;
      const name = p.name || p.nombre || '';
      if (selectedCategory !== 'Todas' && cat !== selectedCategory) return false;
      if (filterLowStock && stockById.get(p.id) > Number(p.stockMinimo ?? 5)) return false;
      if (filterZeroPrice && Number(p.precioUnidadUsd || 0) > 0) return false;
      if (!hasQuery) return true;
      const summary = formatComboComponentsSummary(p, productsById);
      return matchesSearchQuery([name, p.sku, p.brand, cat, p.calibre, summary], deferredQuery);
    });
  }, [activeProducts, productsById, stockById, deferredQuery, selectedCategory, filterLowStock, filterZeroPrice]);

  const openCreateModal = () => {
    if (!canEditPrice) return;
    setEditingId(null);
    setForm(emptyProductForm(categories[0] || 'Otro'));
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingId(product.id);
    setForm({
      name: product.name || product.nombre || '',
      isCombo: Boolean(product.isCombo),
      comboItems: Array.isArray(product.comboItems) ? product.comboItems : [],
      sku: product.sku || '',
      brand: product.brand || '',
      category: product.category || product.categoria || categories[0] || 'Otro',
      cantidadCajaTexto: product.cantidadCajaTexto || '',
      unidadesPorCaja: Number(product.unidadesPorCaja || 1),
      tirosPorUnidad: product.tirosPorUnidad ?? '',
      calibre: product.calibre || '',
      costoCajaUsd: canViewCost ? Number(product.costoCajaUsd || 0) : 0,
      precioUnidadUsd: Number(product.precioUnidadUsd || 0),
      precioCajaUsd: Number(product.precioCajaUsd || 0),
      stockUnidades: Number(product.stockUnidades || 0),
      originalStock: Number(product.stockUnidades || 0),
      stockMinimo: Number(product.stockMinimo ?? 4),
      notasEmpaque: product.notasEmpaque || '',
      foto: product.foto || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');
    setUploadingPhoto(true);
    try {
      const { blob, dataUrl } = await compressImage(file, 720, 0.82);
      let finalPhoto = dataUrl;
      if (typeof uploadProductMedia === 'function') {
        const uploaded = await uploadProductMedia(blob, dataUrl, editingId);
        if (typeof uploaded === 'string' && uploaded.trim()) {
          finalPhoto = uploaded.trim();
        } else if (uploaded && typeof uploaded === 'object' && uploaded.url) {
          finalPhoto = uploaded.url;
        }
      }
      setForm((prev) => ({ ...prev, foto: finalPhoto }));
    } catch (err) {
      setFormError(String(err?.message || 'Error al procesar imagen.'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!editingId && !canEditPrice) {
      setFormError('Solo administradores pueden crear productos.');
      return;
    }
    if (!form.name.trim()) {
      setFormError('El nombre del producto es obligatorio.');
      return;
    }

    const comboItems = form.isCombo ? form.comboItems.map(({ productId, qty }) => {
      const p = productsById.get(productId);
      return { productId, name: p?.name || p?.nombre || '', qty: Number(qty) };
    }) : [];
    if (canEditPrice && form.isCombo) {
      if (!comboItems.length) {
        setFormError('Agrega al menos un componente al combo.');
        return;
      }
      if (comboItems.some(({ productId, name, qty }) =>
        !name || productId === editingId || productsById.get(productId)?.isCombo || !Number.isSafeInteger(qty) || qty < 1
      )) {
        setFormError('Revisa los componentes. Cada producto debe estar disponible y tener una cantidad entera positiva.');
        return;
      }
    }

    // Una venta en otro teléfono puede haber cambiado el stock mientras se editaba la ficha.
    const stockUnidades = Math.max(0, Math.round(numVe(form.stockUnidades)));
    const nextUnitsPerBox = form.isCombo ? 1 : Math.max(1, Math.round(numVe(form.unidadesPorCaja || 1)));
    const nextBoxCost = round2(Math.max(0, numVe(form.costoCajaUsd)));
    const existingEditing = editingId ? productsById.get(editingId) : null;
    const costPatch = canViewCost
      ? {
          costoCajaUsd: nextBoxCost,
          ...(existingEditing && nextBoxCost !== round2(Number(existingEditing.costoCajaUsd || 0))
            ? { costoUnidadUsd: nextBoxCost > 0 ? round2(nextBoxCost / nextUnitsPerBox) : 0 }
            : {}),
        }
      : {};
    const payload = {
      name: form.name.trim(),
      nombre: form.name.trim(),
      sku: form.sku.trim(),
      brand: form.brand.trim(),
      category: form.category || 'Otro',
      categoria: form.category || 'Otro',
      cantidadCajaTexto: form.cantidadCajaTexto.trim(),
      unidadesPorCaja: nextUnitsPerBox,
      tirosPorUnidad: form.tirosPorUnidad === '' ? null : numVe(form.tirosPorUnidad),
      calibre: form.calibre.trim(),
      ...costPatch,
      ...(canEditPrice
        ? {
            precioUnidadUsd: round2(Math.max(0, numVe(form.precioUnidadUsd))),
            precioCajaUsd: form.isCombo ? 0 : round2(Math.max(0, numVe(form.precioCajaUsd))),
            isCombo: form.isCombo,
            comboItems,
          }
        : {}),
      ...(!form.isCombo && stockUnidades !== form.originalStock ? { stockUnidades } : {}),
      stockMinimo: Math.max(0, Math.round(numVe(form.stockMinimo))),
      notasEmpaque: form.notasEmpaque.trim(),
      foto: form.foto,
    };

    setSavingModal(true);
    try {
      if (editingId) {
        await updateProduct(editingId, payload);
        setStatusBanner(`Producto "${payload.name}" actualizado.`);
      } else {
        await addProduct(payload);
        setStatusBanner(`Producto "${payload.name}" agregado al catalogo.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(String(err?.message || 'No se pudo guardar el producto.'));
    } finally {
      setSavingModal(false);
    }
  };

  const handleDelete = async (product) => {
    if (!canEditPrice) return;
    if (!window.confirm(`Eliminar "${product.name}" del inventario?`)) return;
    try {
      await deleteProduct(product.id);
      setStatusBanner(`Producto "${product.name}" eliminado.`);
    } catch (err) {
      setStatusBanner(String(err?.message || 'No se pudo eliminar el producto.'));
    }
  };

  const commitTableRow = async (product, { closeCard = false } = {}) => {
    const draft = tableDrafts[product.id];
    if (!draft) return;

    const unitsPerBox = Math.max(1, Number(product.unidadesPorCaja || 1));
    const nextBoxCost = round2(Math.max(0, numVe(draft.costoCajaUsd)));
    const costChanged = canViewCost && nextBoxCost !== round2(Number(product.costoCajaUsd || 0));
    const patch = {
      ...(canViewCost
        ? {
            costoCajaUsd: nextBoxCost,
            ...(costChanged
              ? { costoUnidadUsd: nextBoxCost > 0 ? round2(nextBoxCost / unitsPerBox) : 0 }
              : {}),
          }
        : {}),
      ...(canEditPrice
        ? {
            precioUnidadUsd: round2(Math.max(0, numVe(draft.precioUnidadUsd))),
            precioCajaUsd: round2(Math.max(0, numVe(draft.precioCajaUsd))),
          }
        : {}),
      ...(!product.isCombo ? { stockUnidades: Math.max(0, Math.round(numVe(draft.stockUnidades))) } : {}),
    };

    const unchanged =
      (!canViewCost || patch.costoCajaUsd === round2(Number(product.costoCajaUsd || 0))) &&
      (!canEditPrice ||
        (patch.precioUnidadUsd === round2(Number(product.precioUnidadUsd || 0)) &&
          patch.precioCajaUsd === round2(Number(product.precioCajaUsd || 0)))) &&
      (product.isCombo || patch.stockUnidades === Number(product.stockUnidades || 0));

    if (unchanged) {
      if (closeCard) {
        setQuickEditCards((prev) => ({ ...prev, [product.id]: false }));
      }
      return;
    }

    try {
      await updateProduct(product.id, patch);
      setSavedRowId(product.id);
      setTimeout(() => {
        setSavedRowId((curr) => (curr === product.id ? null : curr));
      }, 1400);
      if (closeCard) {
        setQuickEditCards((prev) => ({ ...prev, [product.id]: false }));
      }
    } catch (err) {
      setStatusBanner(String(err?.message || 'No se pudo actualizar el producto.'));
    }
  };

  const toggleQuickCard = (productId) => {
    setQuickEditCards((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const openStockModal = (product) => {
    setStockModalProduct(product);
    setAdjustDirection('entrada');
    setAdjustUnitType(Number(product.unidadesPorCaja || 1) > 1 ? 'caja' : 'unidad');
    setAdjustAmount('1');
    setAdjustReason('Compra / reposicion');
  };

  const computedStockDelta = useMemo(() => {
    if (!stockModalProduct) return 0;
    const raw = Math.max(0, Math.round(Number(adjustAmount || 0)));
    const mult =
      adjustUnitType === 'caja'
        ? Math.max(1, Number(stockModalProduct.unidadesPorCaja || 1))
        : 1;
    return adjustDirection === 'entrada' ? raw * mult : -(raw * mult);
  }, [stockModalProduct, adjustAmount, adjustUnitType, adjustDirection]);

  const handleConfirmStockAdjust = async (e) => {
    e.preventDefault();
    if (!stockModalProduct || computedStockDelta === 0) return;
    setSavingStock(true);
    try {
      await adjustStock(
        stockModalProduct.id,
        computedStockDelta,
        adjustDirection === 'entrada' ? 'entrada' : 'salida',
        adjustReason.trim() || 'Ajuste manual',
      );
      setStatusBanner(
        `Stock de "${stockModalProduct.name || stockModalProduct.nombre}" ajustado (${computedStockDelta > 0 ? `+${computedStockDelta}` : computedStockDelta} uds).`,
      );
      setStockModalProduct(null);
    } catch (err) {
      setStatusBanner(String(err?.message || 'Error al ajustar stock.'));
    } finally {
      setSavingStock(false);
    }
  };

  const handleExportExcel = async () => {
    if (!canExportExcel || exporting) return;
    setExporting(true);
    try {
      await exportCatalogExcel(activeProducts, {
        ...settings,
        rateBcv: activeRate || settings?.rateBcv,
        activeRate,
      });
    } catch (err) {
      setStatusBanner(String(err?.message || 'No se pudo exportar el catalogo a Excel.'));
    } finally {
      setExporting(false);
    }
  };

  const handleRefreshRates = async () => {
    if (typeof refreshBcvRate !== 'function' || refreshingRates) return;
    setRefreshingRates(true);
    try {
      const res = await refreshBcvRate();
      setStatusBanner(
        `Tasas actualizadas (API Finve): BCV ${formatBs(Number(res?.rateBcv || 0))} · Paralelo ${formatBs(Number(res?.rateParalelo || 0))}`,
      );
    } catch (err) {
      setStatusBanner(String(err?.message || 'No se pudieron actualizar las tasas desde API Finve.'));
    } finally {
      setRefreshingRates(false);
    }
  };

  const editingProduct = editingId ? productsById.get(editingId) : null;
  const activeRateLabel = String(rateMode || 'bcv').toLowerCase() === 'paralelo' ? 'Paralelo' : 'BCV';

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventario y Precios</h1>
          <p className="page-subtitle">
            {activeProducts.length} productos · {lowStockCount} en stock bajo · {zeroPriceCount} sin precio ($0)
          </p>
        </div>

        <div className="row-gap">
          <div style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 8, overflow: 'hidden', backgroundColor: 'var(--surface)' }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{
                borderRadius: 0,
                backgroundColor: viewMode === 'cards' ? 'var(--sidebar)' : 'transparent',
                color: viewMode === 'cards' ? '#FFF' : 'var(--ink-secondary)',
              }}
              onClick={() => setViewMode('cards')}
            >
              <LayoutGrid size={14} />
              <span>Tarjetas</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{
                borderRadius: 0,
                backgroundColor: viewMode === 'table' ? 'var(--sidebar)' : 'transparent',
                color: viewMode === 'table' ? '#FFF' : 'var(--ink-secondary)',
              }}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={14} />
              <span>Edicion rapida</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setKardexProductId('')}
          >
            <History size={14} />
            <span>Movimientos ({movements.length})</span>
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleRefreshRates}
            disabled={refreshingRates}
            title="Actualizar BCV, EUR y Paralelo desde API Finve"
          >
            <RefreshCw size={14} className={refreshingRates ? 'spin' : undefined} />
            <span>{refreshingRates ? 'Actualizando...' : `${activeRateLabel}: ${formatBs(activeRate)}`}</span>
          </button>

          {canExportExcel && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleExportExcel}
              disabled={exporting}
            >
              <Download size={14} />
              <span>{exporting ? 'Exportando...' : 'Excel'}</span>
            </button>
          )}

          {canEditPrice && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
              <Plus size={15} />
              <span>Nuevo</span>
            </button>
          )}
        </div>
      </div>

      {(!canViewCost || !canEditPrice) && (
        <div className="alert alert-info" style={{ padding: '8px 12px', fontSize: 12.5 }}>
          <div className="alert-content">
            <Lock size={14} />
            <span>
              Modo colaborador: puedes consultar el catalogo y ajustar stock. Costos, edicion de precios y eliminacion estan reservados para administradores.
            </span>
          </div>
        </div>
      )}

      {statusBanner && (
        <div className="alert alert-success">
          <div className="alert-content">
            <Check size={16} />
            <span>{statusBanner}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setStatusBanner('')}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Search & Quick Filters */}
      <div className="stack-sm">
        <div className="row-gap">
          <div className="search-box">
            <Search size={16} className="search-box-icon" />
            <input
              type="text"
              className="input"
              placeholder="Buscar por nombre, codigo, marca o calibre..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setQuery('')}
                aria-label="Limpiar"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            type="button"
            className={`pill ${filterLowStock ? 'active' : ''}`}
            onClick={() => setFilterLowStock((v) => !v)}
          >
            <AlertTriangle size={13} />
            <span>Stock bajo ({lowStockCount})</span>
          </button>

          <button
            type="button"
            className={`pill accent ${filterZeroPrice ? 'active' : ''}`}
            onClick={() => setFilterZeroPrice((v) => !v)}
          >
            <DollarSign size={13} />
            <span>Sin precio ({zeroPriceCount})</span>
          </button>
        </div>

        <div className="pills-row">
          <button
            type="button"
            className={`pill accent ${selectedCategory === 'Todas' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('Todas')}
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
      </div>

      {/* Cards or Fast Edit Table */}
      {filteredProducts.length === 0 ? (
        <div className="empty-state">
          <Package size={28} />
          <div style={{ fontWeight: 600, color: 'var(--ink)' }}>Sin coincidencias</div>
          <div style={{ fontSize: 13 }}>Ajusta los filtros o agrega un producto nuevo.</div>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="pos-grid inventory-grid">
          {filteredProducts.map((p) => {
            const stock = stockById.get(p.id);
            const minStock = Number(p.stockMinimo ?? 5);
            const unitsPerBox = Math.max(1, Number(p.unidadesPorCaja || 1));
            const fullBoxes = Math.floor(stock / unitsPerBox);
            const unitCost = Number(p.costoUnidadUsd || 0) || round2(Number(p.costoCajaUsd || 0) / unitsPerBox) ||
              (p.isCombo && canViewCost ? comboTotals(p.comboItems || [], productsById).cost : 0);
            const unitPrice = Number(p.precioUnidadUsd || 0);
            const boxPrice = Number(p.precioCajaUsd || 0);
            const isQuickEditing = Boolean(quickEditCards[p.id]);
            const isSaved = savedRowId === p.id;
            const draft = tableDrafts[p.id] || {
              costoCajaUsd: String(Number(p.costoCajaUsd || 0)),
              precioUnidadUsd: String(Number(p.precioUnidadUsd || 0)),
              precioCajaUsd: String(Number(p.precioCajaUsd || 0)),
              stockUnidades: String(Number(p.stockUnidades || 0)),
            };

            return (
              <article key={p.id} className="product-card">
                <div className="product-thumb-wrap">
                  {p.foto ? (
                    <img src={p.foto} alt={p.name} className="product-thumb" loading="lazy" />
                  ) : (
                    <div className="product-thumb-fallback">
                      <Package size={28} />
                    </div>
                  )}
                  <span
                    className={`product-stock-chip ${
                      stock <= 0 ? 'zero' : stock <= minStock ? 'low' : ''
                    }`}
                  >
                    {stock} {p.isCombo ? 'combos' : 'uds'}{unitsPerBox > 1 ? ` · ${fullBoxes} cj` : ''}
                  </span>
                </div>

                <div className="product-body">
                  <div>
                    <div className="row-between" style={{ gap: 6 }}>
                      <span className="badge">{p.category || p.categoria}</span>
                      {p.sku && <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{p.sku}</span>}
                    </div>
                    <h3 className="product-title" style={{ marginTop: 6 }}>{p.name || p.nombre}</h3>
                    {p.isCombo && (
                      <div className="combo-components-note">
                        <span className="combo-badge">Combo</span> {formatComboComponentsSummary(p, productsById)}
                      </div>
                    )}
                    {p.brand && (
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {p.brand}
                      </div>
                    )}
                  </div>

                  <div className="product-meta-row">
                    {p.cantidadCajaTexto && <span className="badge">{p.cantidadCajaTexto}</span>}
                    {p.tirosPorUnidad && <span className="badge">{p.tirosPorUnidad} tiros</span>}
                    {p.calibre && <span className="badge">{p.calibre}</span>}
                  </div>

                  {isQuickEditing ? (
                    <div className="mobile-inline-card-editor" style={{ marginTop: 'auto' }}>
                      <div className="mobile-inline-card-grid">
                        {canViewCost && (
                          <div>
                            <label className="mobile-inline-field-label">{p.isCombo ? 'Costo $' : 'Costo Caja $'}</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="input input-sm mono"
                              value={draft.costoCajaUsd}
                              onChange={(e) =>
                                setTableDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, costoCajaUsd: e.target.value },
                                }))
                              }
                            />
                            <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                              {formatBs(numVe(draft.costoCajaUsd) * activeRate)}
                            </div>
                          </div>
                        )}
                        <div>
                          <label className="mobile-inline-field-label">Precio Ud $</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="input input-sm mono"
                            disabled={!canEditPrice}
                            value={draft.precioUnidadUsd}
                            onChange={(e) =>
                              setTableDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...draft, precioUnidadUsd: e.target.value },
                              }))
                            }
                          />
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {formatBs(numVe(draft.precioUnidadUsd) * activeRate)}
                          </div>
                        </div>
                        <div>
                          <label className="mobile-inline-field-label">Precio Caja $</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="input input-sm mono"
                            disabled={!canEditPrice || p.isCombo}
                            value={draft.precioCajaUsd}
                            onChange={(e) =>
                              setTableDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...draft, precioCajaUsd: e.target.value },
                              }))
                            }
                          />
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {formatBs(numVe(draft.precioCajaUsd) * activeRate)}
                          </div>
                        </div>
                        <div>
                          <label className="mobile-inline-field-label">Stock (uds)</label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className="input input-sm mono"
                            disabled={p.isCombo}
                            value={p.isCombo ? stock : draft.stockUnidades}
                            onChange={(e) =>
                              setTableDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...draft, stockUnidades: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                      <div className="row-gap">
                        <button
                          type="button"
                          className={`btn btn-xs ${isSaved ? 'btn-success' : 'btn-primary'}`}
                          style={{ flex: 1 }}
                          onClick={() => commitTableRow(p, { closeCard: true })}
                        >
                          <Check size={13} />
                          <span>Guardar</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => toggleQuickCard(p.id)}
                        >
                          Cerrar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        marginTop: 'auto',
                        paddingTop: 8,
                        borderTop: '1px solid var(--border)',
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 6,
                        fontSize: 12,
                      }}
                    >
                      <div>
                        <div style={{ color: 'var(--ink-muted)', fontSize: 11 }}>Venta Ud</div>
                        <div
                          className="mono"
                          style={{
                            fontWeight: 800,
                            color: unitPrice > 0 ? 'var(--ink)' : 'var(--warning)',
                          }}
                        >
                          {formatUsd(unitPrice)}
                        </div>
                        {unitPrice > 0 && (
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                            {formatBs(unitPrice * activeRate)}
                          </div>
                        )}
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ color: 'var(--ink-muted)', fontSize: 11 }}>
                          {unitsPerBox > 1 ? `Caja x${unitsPerBox}` : canViewCost ? 'Costo Ud' : 'Empaque'}
                        </div>
                        <div className="mono" style={{ fontWeight: 700 }}>
                          {unitsPerBox > 1
                            ? formatUsd(boxPrice > 0 ? boxPrice : round2(unitPrice * unitsPerBox))
                            : canViewCost
                              ? formatUsd(unitCost)
                              : 'Unitario'}
                        </div>
                        {unitsPerBox > 1 && (boxPrice > 0 || unitPrice > 0) && (
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                            {formatBs((boxPrice > 0 ? boxPrice : round2(unitPrice * unitsPerBox)) * activeRate)}
                          </div>
                        )}
                        {unitsPerBox <= 1 && canViewCost && unitCost > 0 && (
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                            {formatBs(unitCost * activeRate)}
                          </div>
                        )}
                        {canViewCost && !p.isCombo && Number(p.costoCajaUsd || 0) > 0 && (
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                            Costo cj: {formatUsd(Number(p.costoCajaUsd || 0))} ({formatBs(Number(p.costoCajaUsd || 0) * activeRate)})
                          </div>
                        )}
                        {canViewCost && !p.isCombo && Number(p.costoCajaUsd || 0) <= 0 && p.costoFacturaRef && (
                          <div
                            style={{ fontSize: 10.5, color: 'var(--warning)', fontWeight: 600 }}
                            title={p.costoFacturaRef}
                          >
                            Ref. fact. (conf. pack)
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="stack-sm" style={{ gap: 6, marginTop: 4 }}>
                    <button
                      type="button"
                      className={`btn btn-xs ${isQuickEditing ? 'btn-dark' : isSaved ? 'btn-success' : 'btn-soft-accent'}`}
                      style={{ width: '100%' }}
                      onClick={() => toggleQuickCard(p.id)}
                      disabled={p.isCombo && !canEditPrice}
                    >
                      <DollarSign size={13} />
                      <span>
                        {isQuickEditing
                          ? 'Ocultar editor'
                          : isSaved
                            ? 'Guardado'
                            : p.isCombo
                              ? canEditPrice ? 'Precio' : 'Stock calculado'
                              : canEditPrice ? 'Precio/Stock' : 'Stock rápido'}
                      </span>
                    </button>

                    <button type="button" className="btn btn-outline btn-xs" onClick={() => setKardexProductId(p.id)}>
                      <History size={13} />
                      <span>Kárdex</span>
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {!p.isCombo && (
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          style={{ flex: 1, padding: '5px 6px' }}
                          onClick={() => openStockModal(p)}
                        >
                          <ArrowUpDown size={12} />
                          <span>Stock</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-outline btn-xs"
                        style={{ flex: 1, padding: '5px 6px' }}
                        onClick={() => openEditModal(p)}
                      >
                        <Edit3 size={12} />
                        <span>Editar</span>
                      </button>
                      {canEditPrice && (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28, color: 'var(--danger)', flexShrink: 0 }}
                          onClick={() => handleDelete(p)}
                          title="Eliminar"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Fast Edit Table */
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Empaque</th>
                {canViewCost && <th style={{ width: 110 }}>Costo Caja ($)</th>}
                <th style={{ width: 110 }}>Precio Ud ($)</th>
                <th style={{ width: 110 }}>Precio Caja ($)</th>
                <th style={{ width: 100 }}>Stock (uds)</th>
                <th style={{ width: 120 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => {
                const draft = tableDrafts[p.id] || {
                  costoCajaUsd: String(p.costoCajaUsd || 0),
                  precioUnidadUsd: String(p.precioUnidadUsd || 0),
                  precioCajaUsd: String(p.precioCajaUsd || 0),
                  stockUnidades: String(p.stockUnidades || 0),
                };
                const unitsPerBox = Math.max(1, Number(p.unidadesPorCaja || 1));
                const stock = p.isCombo ? stockById.get(p.id) : draft.stockUnidades;
                const isLow = Number(stock) <= Number(p.stockMinimo ?? 5);
                const isSaved = savedRowId === p.id;

                return (
                  <tr key={p.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 190 }}>
                        {p.foto ? (
                          <img
                            src={p.foto}
                            alt={p.name}
                            style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }}
                            loading="lazy"
                          />
                        ) : (
                          <div
                            style={{
                              width: 40,
                              height: 40,
                              borderRadius: 6,
                              backgroundColor: 'var(--surface-muted)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Package size={16} color="var(--ink-muted)" />
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name || p.nombre}</div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            {p.category || p.categoria} {p.sku ? `· ${p.sku}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div style={{ fontSize: 12 }}>
                        <div>{p.isCombo ? 'Combo' : unitsPerBox > 1 ? `x${unitsPerBox} uds/caja` : 'Unitario'}</div>
                        {p.cantidadCajaTexto && (
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            {p.cantidadCajaTexto}
                          </div>
                        )}
                      </div>
                    </td>

                    {canViewCost && (
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="input input-sm mono"
                          value={draft.costoCajaUsd}
                          onChange={(e) =>
                            setTableDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, costoCajaUsd: e.target.value },
                            }))
                          }
                          onBlur={() => commitTableRow(p)}
                          onKeyDown={(e) => e.key === 'Enter' && commitTableRow(p)}
                        />
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                          {numVe(draft.costoCajaUsd) > 0
                            ? formatBs(numVe(draft.costoCajaUsd) * activeRate)
                            : p.costoFacturaRef
                              ? 'Ref. fact.'
                              : formatBs(0)}
                        </div>
                      </td>
                    )}

                    <td>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input input-sm mono"
                        disabled={!canEditPrice}
                        title={!canEditPrice ? 'Solo administradores pueden editar precios' : undefined}
                        style={{
                          borderColor:
                            Number(draft.precioUnidadUsd || 0) <= 0 ? 'var(--warning)' : undefined,
                        }}
                        value={draft.precioUnidadUsd}
                        onChange={(e) =>
                          setTableDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...draft, precioUnidadUsd: e.target.value },
                          }))
                        }
                        onBlur={() => canEditPrice && commitTableRow(p)}
                        onKeyDown={(e) => e.key === 'Enter' && canEditPrice && commitTableRow(p)}
                      />
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {formatBs(numVe(draft.precioUnidadUsd) * activeRate)}
                      </div>
                    </td>

                    <td>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input input-sm mono"
                        disabled={!canEditPrice || p.isCombo}
                        title={!canEditPrice ? 'Solo administradores pueden editar precios' : undefined}
                        value={draft.precioCajaUsd}
                        onChange={(e) =>
                          setTableDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...draft, precioCajaUsd: e.target.value },
                          }))
                        }
                        onBlur={() => canEditPrice && commitTableRow(p)}
                        onKeyDown={(e) => e.key === 'Enter' && canEditPrice && commitTableRow(p)}
                      />
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {formatBs(numVe(draft.precioCajaUsd) * activeRate)}
                      </div>
                    </td>

                    <td>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="input input-sm mono"
                        style={{
                          borderColor: isLow ? 'var(--warning)' : undefined,
                        }}
                        disabled={p.isCombo}
                        value={stock}
                        onChange={(e) =>
                          setTableDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...draft, stockUnidades: e.target.value },
                          }))
                        }
                        onBlur={() => commitTableRow(p)}
                        onKeyDown={(e) => e.key === 'Enter' && commitTableRow(p)}
                      />
                    </td>

                    <td>
                      <div className="row-gap" style={{ flexWrap: 'nowrap' }}>
                        <button
                          type="button"
                          className={`btn btn-xs ${isSaved ? 'btn-success' : 'btn-outline'}`}
                          onClick={() => commitTableRow(p)}
                          title="Guardar fila"
                        >
                          <Check size={13} />
                        </button>
                        {!p.isCombo && (
                          <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            onClick={() => openStockModal(p)}
                            title="Ajustar stock"
                          >
                            <ArrowUpDown size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => setKardexProductId(p.id)}
                          title="Kárdex"
                        >
                          <History size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => openEditModal(p)}
                          title="Editar ficha completa"
                        >
                          <Edit3 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {kardexProductId !== null && (
        <KardexModal
          products={products}
          movements={movements}
          sales={sales}
          initialProductId={kardexProductId}
          onClose={() => setKardexProductId(null)}
        />
      )}

      {/* Modal Create / Edit Product */}
      {modalOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="modal-panel wide">
            <div className="modal-header">
              <h3 className="modal-title">
                <Package size={18} color="var(--accent)" />
                <span>{editingId ? 'Editar producto' : 'Nuevo producto'}</span>
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="modal-body stack-md">
              {/* Photo uploader */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <div
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: 10,
                    overflow: 'hidden',
                    border: '1px solid var(--border-strong)',
                    backgroundColor: 'var(--surface-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {form.foto ? (
                    <img
                      src={form.foto}
                      alt="Vista previa"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Package size={24} color="var(--ink-muted)" />
                  )}
                </div>

                <div className="stack-sm">
                  <label className="btn btn-outline btn-sm" style={{ cursor: uploadingPhoto ? 'wait' : 'pointer' }}>
                    <Camera size={14} />
                    <span>
                      {uploadingPhoto
                        ? 'Subiendo foto...'
                        : form.foto
                          ? 'Cambiar foto'
                          : 'Subir foto'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      disabled={uploadingPhoto}
                      onChange={handlePhotoChange}
                    />
                  </label>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    Se comprime automaticamente a JPEG (max 720px).
                  </div>
                </div>
              </div>

              <div className="form-grid-2">
                <div>
                  <label className="field-label">Nombre del producto *</label>
                  <input
                    type="text"
                    className="input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="field-label">Categoria</label>
                  <select
                    className="select"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {canEditPrice && (
                <ComboBuilder
                  form={form}
                  setForm={setForm}
                  productsById={productsById}
                  editingId={editingId}
                />
              )}

              <div className="form-grid-3">
                <div>
                  <label className="field-label">Marca</label>
                  <input
                    type="text"
                    className="input"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Codigo / SKU</label>
                  <input
                    type="text"
                    className="input mono"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Calibre / Medida</label>
                  <input
                    type="text"
                    className="input"
                    placeholder='Ej. 1-1/2" o 6"'
                    value={form.calibre}
                    onChange={(e) => setForm({ ...form, calibre: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid-3">
                <div>
                  <label className="field-label">Texto de caja / empaque</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Ej. 24 UNIDADES"
                    value={form.cantidadCajaTexto}
                    onChange={(e) => setForm({ ...form, cantidadCajaTexto: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Unidades por caja</label>
                  <input
                    type="number"
                    min="1"
                    className="input mono"
                    disabled={form.isCombo}
                    value={form.isCombo ? 1 : form.unidadesPorCaja}
                    onChange={(e) => setForm({ ...form, unidadesPorCaja: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Tiros por unidad</label>
                  <input
                    type="number"
                    min="0"
                    className="input mono"
                    placeholder="Opcional"
                    value={form.tirosPorUnidad}
                    onChange={(e) => setForm({ ...form, tirosPorUnidad: e.target.value })}
                  />
                </div>
              </div>

              <div className={canViewCost ? 'form-grid-3' : 'form-grid-2'}>
                {canViewCost && (
                  <div>
                    <label className="field-label">{form.isCombo ? 'Costo del combo (USD)' : 'Costo por caja (USD)'}</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="input mono"
                      value={form.costoCajaUsd}
                      onChange={(e) => setForm({ ...form, costoCajaUsd: e.target.value })}
                    />
                    <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                      Equivalente {activeRateLabel}: {formatBs(numVe(form.costoCajaUsd) * activeRate)}
                    </div>
                  </div>
                )}
                <div>
                  <label className="field-label">{form.isCombo ? 'Precio del combo (USD)' : 'Precio venta unidad (USD)'}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input mono"
                    disabled={!canEditPrice}
                    value={form.precioUnidadUsd}
                    onChange={(e) => setForm({ ...form, precioUnidadUsd: e.target.value })}
                  />
                  <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                    Equivalente {activeRateLabel}: {formatBs(numVe(form.precioUnidadUsd) * activeRate)}
                  </div>
                </div>
                <div>
                  <label className="field-label">Precio venta caja (USD)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input mono"
                    disabled={!canEditPrice || form.isCombo}
                    value={form.isCombo ? 0 : form.precioCajaUsd}
                    onChange={(e) => setForm({ ...form, precioCajaUsd: e.target.value })}
                  />
                  <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                    Equivalente {activeRateLabel}: {formatBs(numVe(form.isCombo ? 0 : form.precioCajaUsd) * activeRate)}
                  </div>
                </div>
              </div>

              {canViewCost && editingProduct?.costoFacturaRef && (
                <div className="alert alert-info" style={{ padding: '8px 12px', fontSize: 12 }}>
                  <div className="alert-content">
                    <span>Referencia factura USD: {editingProduct.costoFacturaRef}</span>
                  </div>
                </div>
              )}

              <div className="form-grid-2">
                <div>
                  <label className="field-label">{form.isCombo ? 'Combos disponibles' : 'Stock actual (unidades)'}</label>
                  <input
                    type="number"
                    min="0"
                    className="input mono"
                    disabled={form.isCombo}
                    value={form.isCombo ? computeComboEffectiveStock(form, productsById) : form.stockUnidades}
                    onChange={(e) => setForm({ ...form, stockUnidades: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Stock minimo alerta</label>
                  <input
                    type="number"
                    min="0"
                    className="input mono"
                    value={form.stockMinimo}
                    onChange={(e) => setForm({ ...form, stockMinimo: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="field-label">Notas de empaque / auditoria</label>
                <textarea
                  rows={2}
                  className="textarea"
                  value={form.notasEmpaque}
                  onChange={(e) => setForm({ ...form, notasEmpaque: e.target.value })}
                />
              </div>

              {formError && (
                <div className="alert alert-danger">
                  <div className="alert-content">
                    <AlertTriangle size={15} />
                    <span>{formError}</span>
                  </div>
                </div>
              )}

              <div className="modal-footer" style={{ margin: '0 -18px -16px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingModal || uploadingPhoto}
                >
                  <Check size={15} />
                  <span>{savingModal ? 'Guardando...' : 'Guardar producto'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Stock Adjustment */}
      {stockModalProduct && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStockModalProduct(null);
          }}
        >
          <div className="modal-panel" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 className="modal-title">
                <ArrowUpDown size={18} color="var(--accent)" />
                <span>Ajustar Stock</span>
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setStockModalProduct(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmStockAdjust} className="modal-body stack-md">
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{stockModalProduct.name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                  Stock actual:{' '}
                  <strong className="mono">{Number(stockModalProduct.stockUnidades || 0)} uds</strong>
                  {Number(stockModalProduct.unidadesPorCaja || 1) > 1
                    ? ` (1 caja = ${stockModalProduct.unidadesPorCaja} uds)`
                    : ''}
                </div>
              </div>

              <div className="form-grid-2">
                <div>
                  <label className="field-label">Tipo de movimiento</label>
                  <select
                    className="select"
                    value={adjustDirection}
                    onChange={(e) => setAdjustDirection(e.target.value)}
                  >
                    <option value="entrada">Entrada (+)</option>
                    <option value="salida">Salida / Merma (-)</option>
                  </select>
                </div>

                <div>
                  <label className="field-label">Unidad</label>
                  <select
                    className="select"
                    value={adjustUnitType}
                    onChange={(e) => setAdjustUnitType(e.target.value)}
                  >
                    {Number(stockModalProduct.unidadesPorCaja || 1) > 1 && (
                      <option value="caja">
                        Cajas (x{stockModalProduct.unidadesPorCaja})
                      </option>
                    )}
                    <option value="unidad">Unidades sueltas</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="field-label">Cantidad</label>
                <input
                  type="number"
                  min="1"
                  className="input mono"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="field-label">Motivo</label>
                <input
                  type="text"
                  className="input"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                />
              </div>

              <div
                className="card card-pad"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <div className="row-between" style={{ fontSize: 13 }}>
                  <span>Nuevo stock resultante:</span>
                  <strong className="mono" style={{ fontSize: 16 }}>
                    {Math.max(
                      0,
                      Number(stockModalProduct.stockUnidades || 0) + computedStockDelta,
                    )}{' '}
                    uds
                  </strong>
                </div>
              </div>

              <div className="modal-footer" style={{ margin: '0 -18px -16px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setStockModalProduct(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingStock}>
                  <Check size={15} />
                  <span>{savingStock ? 'Aplicando...' : 'Confirmar ajuste'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
