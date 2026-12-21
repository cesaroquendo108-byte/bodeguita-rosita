import { Trash2 } from 'lucide-react';
import { comboTotals, computeComboEffectiveStock } from '../lib/combos.js';
import { formatUsd } from '../lib/rates.js';

export default function ComboBuilder({ form, setForm, productsById, editingId }) {
  const items = form.comboItems;
  const selectedIds = new Set(items.map((item) => item.productId));
  const options = Array.from(productsById.values()).filter(
    (p) => !p.isCombo && p.id !== editingId && !selectedIds.has(p.id),
  );
  const { price, cost } = comboTotals(items, productsById);
  const setItems = (comboItems) => setForm({ ...form, comboItems });
  const addComponent = (event) => {
    const product = productsById.get(event.target.value);
    if (!product) return;
    setItems([...items, { productId: product.id, name: product.name || product.nombre, qty: 1 }]);
  };

  return (
    <div className="combo-builder-box">
      <label className="row-gap" style={{ fontWeight: 600 }}>
        <input
          type="checkbox"
          checked={form.isCombo}
          onChange={(e) => setForm({ ...form, isCombo: e.target.checked })}
        />
        Vender como combo
      </label>
      {form.isCombo && (
        <>
          {editingId && form.originalStock > 0 ? (
            <small role="alert">Este producto aún tiene existencias. Registra un combo nuevo o ajusta el stock antes de convertirlo.</small>
          ) : (
            <small>El stock se descuenta de cada componente al vender el combo.</small>
          )}
          <select
            aria-label="Agregar componente"
            className="select"
            value=""
            disabled={!options.length}
            onChange={addComponent}
          >
            <option value="" disabled>{options.length ? 'Agregar componente' : 'No quedan productos disponibles'}</option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>{p.name || p.nombre}{p.sku ? ' · ' + p.sku : ''}</option>
            ))}
          </select>
          {items.map((item, index) => {
            const product = productsById.get(item.productId);
            const name = product?.name || product?.nombre || item.name;
            return (
              <div className="combo-item-row" key={item.productId}>
                <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                  <strong>{name}</strong>
                  <div>
                    {product ? `${formatUsd(product.precioUnidadUsd)} · ${Number(product.stockUnidades || 0)} uds` : 'No disponible'}
                  </div>
                </div>
                <input
                  className="input input-sm mono"
                  style={{ width: 70 }}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  required
                  aria-label={`Cantidad de ${name}`}
                  value={item.qty}
                  onChange={(e) => setItems(items.map((row, i) => i === index ? { ...row, qty: e.target.value } : row))}
                />
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={`Quitar ${name}`}
                  onClick={() => setItems(items.filter((_, i) => i !== index))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
          <div className="row-between">
            <span>Valor suelto</span>
            <strong className="mono">{formatUsd(price)}</strong>
          </div>
          <div className="row-between">
            <span>Costo de componentes</span>
            <strong className="mono">{formatUsd(cost)}</strong>
          </div>
          <div className="row-between">
            <span>Combos disponibles</span>
            <strong className="mono">{computeComboEffectiveStock(form, productsById)}</strong>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={!items.length}
            onClick={() => setForm({ ...form, costoCajaUsd: cost })}
          >
            Usar costo componentes
          </button>
        </>
      )}
    </div>
  );
}
