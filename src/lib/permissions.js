export const ROLES = Object.freeze({
  ADMIN: 'admin',
  COLLABORATOR: 'collaborator',
  REGULAR: 'regular',
});

export const ACTIONS = Object.freeze({
  SALE_CREATE: 'SALE_CREATE',
  SALE_VOID: 'SALE_VOID',
  DEBT_PAYMENT: 'DEBT_PAYMENT',
  INVENTORY_VIEW: 'INVENTORY_VIEW',
  INVENTORY_COST: 'INVENTORY_COST',
  INVENTORY_EDIT_PRICE: 'INVENTORY_EDIT_PRICE',
  INVENTORY_CREATE: 'INVENTORY_CREATE',
  INVENTORY_ADJUST_STOCK: 'INVENTORY_ADJUST_STOCK',
  INVENTORY_DELETE: 'INVENTORY_DELETE',
  EXPENSE_CREATE: 'EXPENSE_CREATE',
  EXPENSE_DELETE: 'EXPENSE_DELETE',
  EXPORT_EXCEL: 'EXPORT_EXCEL',
  SETTINGS_MANAGE: 'SETTINGS_MANAGE',
  CASH_CLOSE: 'cash:close',
  CUSTOMER_MANAGE: 'customer:manage',
});

const COLLABORATOR_ALLOWED_ACTIONS = new Set([
  ACTIONS.SALE_CREATE,
  ACTIONS.DEBT_PAYMENT,
  ACTIONS.INVENTORY_VIEW,
  ACTIONS.INVENTORY_CREATE,
  ACTIONS.INVENTORY_ADJUST_STOCK,
  ACTIONS.EXPENSE_CREATE,
  ACTIONS.CASH_CLOSE,
  ACTIONS.CUSTOMER_MANAGE,
]);

function normalizeRole(role) {
  if (typeof role !== 'string') return '';
  return role.trim().toLowerCase();
}

/**
 * Evalua si un rol (o sesion demo) tiene permiso para ejecutar una accion.
 */
export function can(role, action, ctx = {}) {
  if (ctx?.isDemo === true) return true;

  const normRole = normalizeRole(role);
  if (normRole === ROLES.ADMIN) return true;

  if (normRole === ROLES.COLLABORATOR) {
    const cleanAction = typeof action === 'string' ? action.trim() : '';
    return COLLABORATOR_ALLOWED_ACTIONS.has(cleanAction);
  }

  return false;
}

/**
 * Devuelve la etiqueta legible de un rol para la interfaz.
 */
export function getRoleLabel(role, isDemo = false) {
  if (isDemo === true) return 'Demo local';

  const normRole = normalizeRole(role);
  if (normRole === ROLES.ADMIN) return 'Administrador';
  if (normRole === ROLES.COLLABORATOR) return 'Cajero / Colaborador';
  return 'Sin acceso';
}
