import { useDeferredValue, useMemo, useState } from 'react';
import { History, X } from 'lucide-react';
import { formatCaracasDateTime } from '../lib/rates.js';
import { matchesSearchQuery } from '../lib/search.js';

const MOVEMENT_LABELS = {
  venta: 'Venta',
  entrada: 'Entrada',
  salida: 'Salida',
  ajuste: 'Ajuste',
  anulacion: 'Anulación',
  devolucion: 'Devolución',
};
const MAX_ROWS = 120;

export default function KardexModal({ products, movements: rawMovements, sales, initialProductId, onClose }) {
  const [productId, setProductId] = useState(initialProductId);
  const [type, setType] = useState('');
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);

  // Un segundo teléfono puede haber renumerado el folio tras la venta.
  const movements = useMemo(() => {
    const folios = new Map(sales.map((sale) => [sale.id, sale.folio]));
    return rawMovements.map((m) => {
      const folio = folios.get(m.saleId);
      if (!folio || !m.folio || m.folio === folio) return m;
      return { ...m, folio, reason: m.reason?.replace(m.folio, folio) };
    });
  }, [sales, rawMovements]);

  const productMap = useMemo(() => {
    const map = new Map(products.map((p) => [p.id, p]));
    // Los productos retirados siguen disponibles para consultar su historial.
    for (const m of movements) {
      if (m.productId && !map.has(m.productId)) {
        map.set(m.productId, { id: m.productId, name: m.productName || m.productId });
      }
    }
    return map;
  }, [products, movements]);

  const combo = productMap.get(productId)?.isCombo;
  const rows = useMemo(() => {
    const components = combo ? new Set(productMap.get(productId).comboItems?.map((c) => c.productId)) : null;
    return movements.filter((m) => {
      if (productId && m.productId !== productId && !components?.has(m.productId)) return false;
      if (type && m.type !== type) return false;
      const product = productMap.get(m.productId);
      return matchesSearchQuery([
        m.productName, product?.name, product?.nombre, product?.sku,
        m.reason, m.folio, m.userName, m.userEmail, MOVEMENT_LABELS[m.type],
      ], search);
    }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }, [movements, productMap, productId, combo, type, search]);

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-panel wide" role="dialog" aria-modal="true" aria-labelledby="kardex-title">
        <div className="modal-header">
          <h3 className="modal-title" id="kardex-title">
            <History size={18} color="var(--accent)" />
            Kárdex de inventario
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body stack-sm">
          <input
            className="input"
            type="search"
            aria-label="Buscar movimientos"
            placeholder="Producto, motivo, folio o usuario"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="form-grid-2">
            <select
              className="select"
              aria-label="Producto"
              style={{ minWidth: 0 }}
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              <option value="">Todos los productos</option>
              {Array.from(productMap.values(), (p) => (
                <option key={p.id} value={p.id}>{p.name || p.nombre}{p.sku ? ' · ' + p.sku : ''}</option>
              ))}
            </select>
            <select className="select" aria-label="Tipo de movimiento" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Todos los movimientos</option>
              {Object.entries(MOVEMENT_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
          {combo && <div className="combo-components-note">Incluye todos los movimientos de los componentes del combo.</div>}
          {!rows.length ? <div className="empty-state">Sin movimientos para estos filtros.</div> : (
            <>
              <small style={{ color: 'var(--ink-muted)' }}>
                {rows.length > MAX_ROWS ? `Últimos ${MAX_ROWS} de ${rows.length} movimientos` : `Movimientos (${rows.length})`}
              </small>
              <div className="kardex-list">
                {rows.slice(0, MAX_ROWS).map((m) => {
                  const delta = Number(m.deltaUnits || 0);
                  const direction = delta > 0 ? 'positive' : delta < 0 ? 'negative' : '';
                  return (
                    <div className="kardex-row" key={m.id} style={{ flexShrink: 0 }}>
                      <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                        <strong>{m.productName || productMap.get(m.productId)?.name || m.productId}</strong>
                        <div>{m.reason || m.folio || MOVEMENT_LABELS[m.type]}</div>
                        <small style={{ color: 'var(--ink-secondary)' }}>
                          {[m.userName || m.userEmail, formatCaracasDateTime(m.createdAt)].filter(Boolean).join(' · ')}
                        </small>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span className={`kardex-delta ${direction}`}>{delta > 0 ? '+' : ''}{delta} uds</span>
                        <div className="mono">{m.previousStock} a {m.newStock}</div>
                        <small>{MOVEMENT_LABELS[m.type] || m.type}</small>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
