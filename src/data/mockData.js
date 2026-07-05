export const ORG = {
  id: 'arocha-1',
  name: 'Refugio J.J. Arocha',
  location: 'Municipio Sucre, Miranda',
  verified: true,
};

export const PARISHES = ['Petare', 'Leoncio Martínez', 'La Dolorita', 'Caucagüita', 'Filas de Mariche'];

// Categorías estilo supermercado (incluye bienes del estado: mobiliario, electrodomésticos, oficina)
export const CATEGORIES = [
  { id: 'Alimentos', icon: '🥫' },
  { id: 'Bebidas', icon: '🥤' },
  { id: 'Agua', icon: '💧' },
  { id: 'Comida preparada', icon: '🍲' },
  { id: 'Medicinas', icon: '💊' },
  { id: 'Insumos médicos', icon: '🩺' },
  { id: 'Higiene', icon: '🧼' },
  { id: 'Limpieza', icon: '🧹' },
  { id: 'Lencería', icon: '🧺' },
  { id: 'Ropa', icon: '👕' },
  { id: 'Colchonetas', icon: '🛏️' },
  { id: 'Electrodomésticos', icon: '🔌' },
  { id: 'Mobiliario', icon: '🪑' },
  { id: 'Oficina', icon: '📎' },
  { id: 'Iluminación', icon: '💡' },
  { id: 'Bebés', icon: '🍼' },
  { id: 'Energía/Gas', icon: '🔋' },
  { id: 'Juguetes', icon: '🧸' },
  { id: 'Voluntarios', icon: '🙋' },
];

// Entes donantes (para fiscalización / trazabilidad de bienes del estado)
export const ENTES = ['CORPOELEC', 'Concejo Municipal', 'Donación China', 'Funsasen', 'Venezuela Productiva', 'Otro'];

export const WALLET_CATEGORIES = ['Donación', 'Alimentos', 'Medicinas', 'Aseo', 'Gas/Energía', 'Transporte', 'Servicios', 'Infraestructura', 'Otro'];
export const URGENCIES = ['Crítico', 'Alto', 'Medio', 'Bajo'];
export const REQ_STATUSES = ['Pendiente', 'En camino', 'Adquirido'];
export const UNITS = ['unidades', 'kg', 'litros', 'paquetes', 'cajas', 'botellones', 'latas', 'bombonas', 'rollos', 'garrafas', 'bultos', 'resmas', 'juegos', 'botellas'];
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const MEALS = ['Desayuno', 'Almuerzo', 'Cena'];
export const SEXES = ['Sin determinar', 'Femenino', 'Masculino'];
export const CONDITIONS = ['Ninguna', 'Hipertensión', 'Diabetes', 'Asma', 'Discapacidad motora', 'Embarazo', 'Otra'];
export const PRESENCE = ['Presente', 'Ausente temporal', 'Egresado'];
export const SCHOOLING = ['No aplica', 'Escolarizado', 'Desescolarizado', 'En tutoría'];
export const SHIFT_TYPES = ['Cocina', 'Limpieza Baños', 'Limpieza Común', 'Seguridad'];
export const LOG_SEVERITIES = ['Info', 'Alerta', 'Emergencia'];
export const ACTIVITY_KINDS = ['Infantil', 'Adultos'];

// ---- Roles de la app ----
export const ROLES = {
  admin: { label: 'Administrador', desc: 'Control total: finanzas, censo, inventario, menú, roles y eliminación.' },
  collaborator: { label: 'Colaborador', desc: 'Registra requerimientos, movimientos de almacén, censo, tomas de medicina, novedades, guardias, préstamos y pases. No toca billetera, no elimina, no edita menú bloqueado.' },
  regular: { label: 'Regular', desc: 'Solo lectura de los datos del refugio.' },
};

export const DEFAULT_ADMINS = ['cesaroquendo10@gmail.com', 'rosa.acosta05@gmail.com', 'mama@refugio.org'];
export const OWNER_EMAIL = 'mama@refugio.org';

// Genera el próximo código de barras ARO-#### a partir del inventario.
export function nextBarcode(inventory) {
  const nums = (inventory || [])
    .map((i) => /^ARO-(\d+)$/.exec(i.barcode || ''))
    .filter(Boolean)
    .map((m) => Number(m[1]));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `ARO-${String(next).padStart(4, '0')}`;
}

// ---- Censo (VACÍO — los refugiados se registran a medida que llegan) ----
export const mockPeople = [];

// ---- Billetera (limpia) ----
export const mockTransactions = [];

// ---- Inventario REAL (recepciones del 04/07/2026) con fiscalización ----
// Campos: barcode (código de barras/QR), ente (donante), isStateAsset (bien del estado), notaEntrega.
const P = 'Petare';
let _bc = 0;
const bc = () => `ARO-${String(++_bc).padStart(4, '0')}`;
const item = (name, category, unit, stock, opts = {}) => ({
  id: `i${_bc + 1}`, orgId: 'arocha-1', barcode: bc(), name, category, unit,
  stock, goal: opts.goal ?? stock, unitCost: opts.unitCost ?? 0, gramsPerUnit: opts.gpu ?? 0,
  ente: opts.ente || 'Otro', isStateAsset: opts.state ?? false, notaEntrega: opts.nota || '', parish: P,
});

export const mockInventory = [
  // === Comerciantes de Petare (02/07/2026) ===
  item('Papel higiénico (rollos)', 'Higiene', 'rollos', 336, { ente: 'Comerciantes de Petare' }),
  item('Refresco 2L', 'Bebidas', 'botellas', 30, { ente: 'Comerciantes de Petare' }),
  item('Arroz (paquete 1kg)', 'Alimentos', 'paquetes', 96, { ente: 'Comerciantes de Petare', gpu: 1000 }),
  item('Harina Juana (paquete 1kg)', 'Alimentos', 'paquetes', 120, { ente: 'Comerciantes de Petare', gpu: 1000 }),
  item('Agua mineral', 'Agua', 'litros', 7, { ente: 'Comerciantes de Petare' }),
  item('Agua mineral (1.5L)', 'Agua', 'botellas', 11, { ente: 'Comerciantes de Petare' }), // 12 recibidas, 1 despachada

  // === CORPOELEC — Nota de Entrega 2026-215 / 2026-216 (bienes del estado) ===
  item('Juegos de sábanas individuales', 'Lencería', 'juegos', 50, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Toallas de baño', 'Lencería', 'unidades', 50, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Lavadora/secadora Daewoo 9kg', 'Electrodomésticos', 'unidades', 4, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Papel higiénico (bulto)', 'Higiene', 'bultos', 5, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Nevera Daewoo', 'Electrodomésticos', 'unidades', 5, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Cafetera Sankey', 'Electrodomésticos', 'unidades', 4, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Microondas Sansy', 'Electrodomésticos', 'unidades', 4, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Filtro de agua Hyundai', 'Electrodomésticos', 'unidades', 5, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Televisor 32"', 'Electrodomésticos', 'unidades', 4, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Sillas plásticas', 'Mobiliario', 'unidades', 40, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Literas', 'Mobiliario', 'unidades', 2, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Colchones', 'Colchonetas', 'unidades', 4, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Aire acondicionado 14.500 BTU', 'Electrodomésticos', 'unidades', 4, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),

  // === CORPOELEC — sin nota de entrega (limpieza, oficina, mobiliario) ===
  item('Cloro 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Desinfectante 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Desengrasante 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Jabón líquido 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Cepillos de barrer', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Palos de escoba', 'Limpieza', 'unidades', 48, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Palas recogedoras', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Haraganes (Súper)', 'Limpieza', 'unidades', 12, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Paños amarillos', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Coletos', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Papel sanitario (rollos)', 'Higiene', 'rollos', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Bolsas blancas para papelera', 'Limpieza', 'unidades', 1000, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Bolsas negras grandes 40x100 (paq.)', 'Limpieza', 'paquetes', 5, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Carpetas amarillas oficio', 'Oficina', 'unidades', 1000, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Carpetas amarillas carta', 'Oficina', 'unidades', 1000, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Carpetas marrones', 'Oficina', 'unidades', 1000, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Bolígrafos azules', 'Oficina', 'unidades', 60, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Bolígrafos negros', 'Oficina', 'unidades', 60, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Marcadores de pizarra negros', 'Oficina', 'unidades', 48, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Marcadores de pizarra rojos', 'Oficina', 'unidades', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Marcadores de pizarra azules', 'Oficina', 'unidades', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Marcadores de pizarra verdes', 'Oficina', 'unidades', 24, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Ganchos para carpetas', 'Oficina', 'unidades', 500, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Engrapadoras', 'Oficina', 'unidades', 2, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Cajas de grapas', 'Oficina', 'cajas', 4, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Cintas de embalaje', 'Oficina', 'unidades', 18, { ente: 'CORPOELEC', state: true, nota: 's/n' }),
  item('Resmas de papel carta', 'Oficina', 'resmas', 10, { ente: 'CORPOELEC', state: true, nota: 's/n (caja 5000 hojas)' }),
  item('Sillas de colores', 'Mobiliario', 'unidades', 40, { ente: 'CORPOELEC', state: true, nota: 's/n (15 verdes, 15 azules, 10 marrones)' }),

  // === Concejo Municipal (vía Marcos) ===
  item('Cloro Kris', 'Limpieza', 'unidades', 12, { ente: 'Concejo Municipal', state: true, nota: 'vía Marcos' }),
  item('Desinfectante Kris (lavanda/floral)', 'Limpieza', 'unidades', 12, { ente: 'Concejo Municipal', state: true, nota: '6 lavanda / 6 floral' }),
  item('Cepillos', 'Limpieza', 'unidades', 6, { ente: 'Concejo Municipal', state: true, nota: 'vía Marcos' }),
  item('Palos de escoba (Concejo)', 'Limpieza', 'unidades', 6, { ente: 'Concejo Municipal', state: true, nota: 'vía Marcos' }),
  item('Coletos (Concejo)', 'Limpieza', 'unidades', 6, { ente: 'Concejo Municipal', state: true, nota: 'vía Marcos' }),
  item('Bolsas negras (Concejo)', 'Limpieza', 'unidades', 48, { ente: 'Concejo Municipal', state: true, nota: 'vía Marcos' }),

  // === Comedor — Funsasen / Venezuela Productiva ===
  item('Mesas de comedor', 'Mobiliario', 'unidades', 11, { ente: 'Venezuela Productiva', state: true, nota: 'Comedor - Funsasen' }),
  item('Bancos de comedor', 'Mobiliario', 'unidades', 19, { ente: 'Venezuela Productiva', state: true, nota: 'Comedor - Funsasen' }),
  item('Ventiladores de pared', 'Electrodomésticos', 'unidades', 5, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Televisor (comedor)', 'Electrodomésticos', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Filtro de agua (comedor)', 'Electrodomésticos', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Carrito de transporte de bandejas (acero, 15 bandejas)', 'Mobiliario', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Reloj de pared', 'Mobiliario', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Lámparas de iluminación', 'Iluminación', 'unidades', 12, { ente: 'Funsasen', state: true, nota: 'Comedor - operativas' }),
];

// ---- Requerimientos (limpio) ----
export const mockRequirements = [];

// ---- Recetas de contingencia (gramos POR PERSONA) ----
export const RECIPES = [
  { id: 'rec1', name: 'Arepa (Harina Juana)', ingredients: [
    { name: 'Harina Juana (paquete 1kg)', grams: 80 }, { name: 'Sal', grams: 2 } ] },
  { id: 'rec2', name: 'Arroz blanco', ingredients: [
    { name: 'Arroz (paquete 1kg)', grams: 80 }, { name: 'Sal', grams: 2 } ] },
];

// ---- Tasas de consumo de aseo ----
export const HYGIENE_RATES = [
  { item: 'Bolsas negras grandes 40x100 (paq.)', per: 'people', people: 15, qtyPerWeek: 1, rule: '1 paquete / 15 personas / semana' },
  { item: 'Cloro Kris', per: 'people', people: 8, qtyPerWeek: 1, rule: '1 unidad / 8 personas / semana' },
  { item: 'Papel higiénico (rollos)', per: 'people', people: 4, qtyPerWeek: 1, rule: '1 rollo / 4 personas / semana' },
];

// ---- Planificador (limpio) ----
export const mockPlanner = {};

// ---- Actividades recreativas (limpio) ----
export const mockActivities = [];

// ---- Habitabilidad del colegio (config base; baños se agregan a mano) ----
export const mockHabitability = {
  waterTankPct: 60,
  nextCistern: '',
  gasFull: 0,
  gasEmpty: 0,
  gasDaysPerTank: 5,
  bathrooms: [],
};

// ---- Activos / préstamos (limpio) ----
export const mockAssets = [];
