import { useDeferredValue, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Share2, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { whatsAppLink } from '../lib/customerContact.js';
import { ACTIONS, can } from '../lib/permissions.js';
import { formatUsd, round2 } from '../lib/rates.js';
import { matchesSearchQuery } from '../lib/search.js';
import { AbonoHistory } from './AbonoReceipt.jsx';

function CustomerForm({ customer, onClose, onSaved }) {
  const { addCustomer, updateCustomer, customers } = useStore();
  const [error, setError] = useState('');

  const handleSave = (event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const data = Object.fromEntries([...fields].map(([key, value]) => [key, value.trim()]));
    if (!data.name) {
      setError('Escribe el nombre del cliente.');
      return;
    }
    try {
      const saved = customer.id ? updateCustomer(customer.id, data) : addCustomer(data);
      if (!saved) {
        setError('No se pudo guardar el cliente. Vuelve a abrir su ficha.');
        return;
      }
      if (!customer.id && customers.some((c) => c.id === saved.id)) {
        setError('El cliente ya está registrado con ese nombre y teléfono.');
        return;
      }
      onSaved();
    } catch (err) {
      setError(err?.message || 'No se pudo guardar el cliente.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal-panel" onSubmit={handleSave} role="dialog" aria-modal="true"
        aria-labelledby="customer-form-title" style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <h3 className="modal-title" id="customer-form-title">
            {customer.id ? 'Editar cliente' : 'Nuevo cliente'}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body stack-md">
          <label>
            <span className="field-label">Nombre</span>
            <input className="input" name="name" required defaultValue={customer.name || ''} />
          </label>
          <div className="form-grid-2">
            <label>
              <span className="field-label">Teléfono</span>
              <input className="input" name="phone" type="tel" defaultValue={customer.phone || ''} />
            </label>
            <label>
              <span className="field-label">Cédula</span>
              <input className="input" name="cedula" defaultValue={customer.cedula || ''} />
            </label>
          </div>
          <label>
            <span className="field-label">Dirección</span>
            <input className="input" name="address" defaultValue={customer.address || ''} />
          </label>
          <label>
            <span className="field-label">Notas</span>
            <textarea className="textarea" name="notes" rows={3} defaultValue={customer.notes || ''} />
          </label>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary">Guardar cliente</button>
        </div>
      </form>
    </div>
  );
}

export default function CustomerDirectory({ onViewReceipt }) {
  const { role, isDemo, customers, sales, deleteCustomer } = useStore();
  const canEdit = can(role, ACTIONS.CUSTOMER_MANAGE, { isDemo });
  const canDelete = can(role, ACTIONS.INVENTORY_DELETE, { isDemo });
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const deferredQuery = useDeferredValue(query);

  const salesByCustomer = useMemo(() => {
    const result = new Map();
    for (const sale of sales) {
      if (!sale.customerId || sale.status === 'anulada' || sale.cancelled || sale.status === 'cancelled') continue;
      if (!result.has(sale.customerId)) {
        result.set(sale.customerId, { purchases: 0, total: 0, pending: 0, withPayments: [] });
      }
      const stats = result.get(sale.customerId);
      stats.purchases += 1;
      stats.total += Number(sale.totalUsd || 0);
      stats.pending += Math.max(0, Number(sale.balanceDueUsd ?? sale.balanceUsd ?? 0));
      if (sale.payments?.length) stats.withPayments.push(sale);
    }
    return result;
  }, [sales]);

  const filtered = useMemo(() => customers.filter((customer) => matchesSearchQuery([
    customer.name, customer.phone, String(customer.phone || '').replace(/\D/g, ''),
    customer.cedula, customer.address, customer.notes,
  ], deferredQuery)).sort((a, b) => String(a.name).localeCompare(b.name, 'es')), [customers, deferredQuery]);

  const handleDelete = (customer) => {
    if (!window.confirm(`¿Eliminar a ${customer.name} del directorio? Se conservarán sus ventas.`)) return;
    setError('');
    try {
      if (!deleteCustomer(customer.id)) setError('El cliente ya no está en el directorio.');
    } catch (err) {
      setError(err?.message || 'No se pudo eliminar el cliente.');
    }
  };

  return (
    <div className="stack-md">
      <div className="row-between">
        <div className="search-box" style={{ flex: '1 1 240px', maxWidth: 420 }}>
          <Search size={16} className="search-box-icon" />
          <input type="search" className="input" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, teléfono o cédula" aria-label="Buscar cliente" />
        </div>
        {canEdit && (
          <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
            <Plus size={15} /> Nuevo cliente
          </button>
        )}
      </div>
      {error && <div role="alert" className="alert alert-danger">{error}</div>}
      {!filtered.length && (
        <div className="empty-state">
          {customers.length ? 'No hay coincidencias.' : 'Aún no hay clientes registrados.'}
        </div>
      )}
      <div className="cards-grid-2">
        {filtered.map((customer) => {
          const stats = salesByCustomer.get(customer.id);
          const pending = round2(stats?.pending || 0);
          const contact = whatsAppLink(customer.phone);
          return (
            <article className="card card-pad stack-md" key={customer.id}
              style={{ minWidth: 0, overflowWrap: 'anywhere', fontSize: 13 }}>
              <div className="stack-sm">
                <h3 style={{ margin: 0, fontSize: 16 }}>{customer.name}</h3>
                {(customer.phone || customer.cedula) && (
                  <div className="mono">
                    {[customer.phone, customer.cedula && `CI ${customer.cedula}`].filter(Boolean).join(' · ')}
                  </div>
                )}
                {customer.address && <div>{customer.address}</div>}
                {customer.notes && <div style={{ color: 'var(--ink-secondary)' }}>{customer.notes}</div>}
              </div>
              <div className="row-between">
                <span>Compras <strong>{stats?.purchases || 0}</strong></span>
                <span>Total comprado <strong>{formatUsd(round2(stats?.total || 0))}</strong></span>
                <span>Deuda activa <strong style={{ color: pending > 0 ? 'var(--danger)' : 'var(--success)' }}>
                  {formatUsd(pending)}
                </strong></span>
              </div>
              {stats?.withPayments.map((sale) => (
                <AbonoHistory key={sale.id} sale={sale} showFolio onView={onViewReceipt} />
              ))}
              <div className="row-gap">
                {contact && (
                  <a className="btn btn-success btn-sm" href={contact} target="_blank" rel="noopener noreferrer">
                    <Share2 size={14} /> WhatsApp
                  </a>
                )}
                {canEdit && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(customer)}>
                    <Pencil size={14} /> Editar
                  </button>
                )}
                {canDelete && pending <= 0.009 && (
                  <button type="button" className="btn btn-soft-danger btn-sm" onClick={() => handleDelete(customer)}>
                    <Trash2 size={14} /> Eliminar
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {editing && (
        <CustomerForm customer={editing} onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setQuery('');
            setError('');
          }} />
      )}
    </div>
  );
}
