export const ORG = {
  id: 'arocha-1',
  name: 'Refugio Arocha',
  location: 'Municipio Sucre, Miranda',
  verified: true,
};

export const PARISHES = [
  'Petare',
  'Leoncio Martínez',
  'La Dolorita',
  'Caucagüita',
  'Filas de Mariche',
];

export const CATEGORIES = [
  { id: 'Alimentos', icon: '🥫' },
  { id: 'Comida preparada', icon: '🍲' },
  { id: 'Agua', icon: '💧' },
  { id: 'Medicinas', icon: '💊' },
  { id: 'Higiene', icon: '🧼' },
  { id: 'Ropa', icon: '👕' },
  { id: 'Herramientas', icon: '🛠️' },
  { id: 'Insumos médicos', icon: '🩺' },
  { id: 'Voluntarios', icon: '🙋' },
];

export const WALLET_CATEGORIES = ['Donación', 'Alimentos', 'Medicinas', 'Transporte', 'Servicios', 'Infraestructura', 'Otro'];
export const URGENCIES = ['Crítico', 'Alto', 'Medio', 'Bajo'];
export const REQ_STATUSES = ['Pendiente', 'En camino', 'Adquirido'];
export const UNITS = ['unidades', 'kg', 'litros', 'paquetes', 'cajas', 'botellones'];
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const MEALS = ['Desayuno', 'Almuerzo', 'Cena'];

// ---- Billetera: saldo inicial + transacciones de prueba ----
export const mockTransactions = [
  { id: 't0', orgId: 'arocha-1', concept: 'Saldo inicial de caja', category: 'Otro', type: 'Ingreso', currency: 'USD', amount: 1250, date: '1 jul. 2026, 08:00 a. m.' },
  { id: 't1', orgId: 'arocha-1', concept: 'Donación Anónima', category: 'Donación', type: 'Ingreso', currency: 'USD', amount: 500, date: '1 jul. 2026, 10:15 a. m.' },
  { id: 't2', orgId: 'arocha-1', concept: 'Compra de Verduras', category: 'Alimentos', type: 'Egreso', currency: 'USD', amount: 45, date: '1 jul. 2026, 12:40 p. m.' },
  { id: 't3', orgId: 'arocha-1', concept: 'Medicinas de Emergencia', category: 'Medicinas', type: 'Egreso', currency: 'USD', amount: 80, date: '1 jul. 2026, 04:20 p. m.' },
];

// ---- Inventario físico ----
export const mockInventory = [
  { id: 'i1', orgId: 'arocha-1', name: 'Agua potable 5L', category: 'Agua', unit: 'botellones', stock: 5, goal: 50, parish: 'Petare' },
  { id: 'i2', orgId: 'arocha-1', name: 'Paracetamol 500mg', category: 'Medicinas', unit: 'cajas', stock: 2, goal: 20, parish: 'Leoncio Martínez' },
  { id: 'i3', orgId: 'arocha-1', name: 'Arroz 1kg', category: 'Alimentos', unit: 'paquetes', stock: 10, goal: 40, parish: 'La Dolorita' },
];

// ---- Requerimientos logisticos ----
export const mockRequirements = [
  { id: 'r1', orgId: 'arocha-1', item: 'Agua potable 5L', qty: 45, cost: 90, urgency: 'Crítico', parish: 'Petare', status: 'Pendiente', date: '1 jul. 2026' },
  { id: 'r2', orgId: 'arocha-1', item: 'Paracetamol 500mg', qty: 18, cost: 54, urgency: 'Crítico', parish: 'Leoncio Martínez', status: 'En camino', date: '1 jul. 2026' },
  { id: 'r3', orgId: 'arocha-1', item: 'Colchonetas', qty: 12, cost: 240, urgency: 'Alto', parish: 'Caucagüita', status: 'Pendiente', date: '1 jul. 2026' },
];

// ---- Planificador semanal (clave: `${dia}|${comida}`) ----
export const mockPlanner = {
  'Lunes|Almuerzo': {
    menu: 'Arroz con lentejas',
    ingredients: [
      { name: 'Arroz 1kg', qty: 5 },
      { name: 'Lentejas', qty: 3 },
    ],
  },
};
