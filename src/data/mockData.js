export const ORG = {
  id: 'arocha-1',
  name: 'Refugio Arocha',
  location: 'Municipio Sucre, Miranda',
  verified: true,
};

export const PARISHES = ['Petare', 'Leoncio Martínez', 'La Dolorita', 'Caucagüita', 'Filas de Mariche'];

export const CATEGORIES = [
  { id: 'Alimentos', icon: '🥫' },
  { id: 'Comida preparada', icon: '🍲' },
  { id: 'Agua', icon: '💧' },
  { id: 'Medicinas', icon: '💊' },
  { id: 'Insumos médicos', icon: '🩺' },
  { id: 'Higiene', icon: '🧼' },
  { id: 'Ropa', icon: '👕' },
  { id: 'Colchonetas', icon: '🛏️' },
  { id: 'Juguetes', icon: '🧸' },
  { id: 'Bebés', icon: '🍼' },
  { id: 'Energía/Gas', icon: '🔋' },
  { id: 'Voluntarios', icon: '🙋' },
];

export const WALLET_CATEGORIES = ['Donación', 'Alimentos', 'Medicinas', 'Aseo', 'Gas/Energía', 'Transporte', 'Servicios', 'Infraestructura', 'Otro'];
export const URGENCIES = ['Crítico', 'Alto', 'Medio', 'Bajo'];
export const REQ_STATUSES = ['Pendiente', 'En camino', 'Adquirido'];
export const UNITS = ['unidades', 'kg', 'litros', 'paquetes', 'cajas', 'botellones', 'latas', 'bombonas'];
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const MEALS = ['Desayuno', 'Almuerzo', 'Cena'];
export const SEXES = ['Femenino', 'Masculino'];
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

// Administradores raíz (siempre admin, aunque la BD falle)
export const DEFAULT_ADMINS = ['cesaroquendo10@gmail.com', 'rosa.acosta05@gmail.com', 'mama@refugio.org'];
export const OWNER_EMAIL = 'mama@refugio.org';

// ---- Censo (con presencia diaria y escolaridad) ----
export const mockPeople = [
  { id: 'p1', orgId: 'arocha-1', name: 'María Rodríguez', age: 42, ci: '12.345.678', sex: 'Femenino', condition: 'Hipertensión', medication: 'Losartán 50mg', parish: 'Petare', presence: 'Presente', schooling: 'No aplica' },
  { id: 'p2', orgId: 'arocha-1', name: 'Carlos Espinoza', age: 8, ci: '—', sex: 'Masculino', condition: 'Asma', medication: 'Albuterol inhalador', parish: 'Petare', presence: 'Presente', schooling: 'Desescolarizado' },
  { id: 'p3', orgId: 'arocha-1', name: 'Juana Pérez', age: 67, ci: '4.567.890', sex: 'Femenino', condition: 'Ninguna', medication: 'Ninguna', parish: 'Petare', presence: 'Presente', schooling: 'No aplica' },
];

// ---- Billetera ----
export const mockTransactions = [
  { id: 't0', orgId: 'arocha-1', concept: 'Saldo inicial de caja', category: 'Otro', type: 'Ingreso', currency: 'USD', amount: 1250, date: '1 jul. 2026, 08:00 a. m.' },
];

// ---- Inventario ----
export const mockInventory = [
  { id: 'i1', orgId: 'arocha-1', name: 'Botellones de agua potable 5L', category: 'Agua', unit: 'botellones', stock: 10, goal: 60, unitCost: 2, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i2', orgId: 'arocha-1', name: 'Bolsas de basura negras (paq. x10)', category: 'Higiene', unit: 'paquetes', stock: 5, goal: 20, unitCost: 1.5, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i3', orgId: 'arocha-1', name: 'Cloro concentrado 1L', category: 'Higiene', unit: 'litros', stock: 2, goal: 15, unitCost: 1.2, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i4', orgId: 'arocha-1', name: 'Colchonetas individuales', category: 'Colchonetas', unit: 'unidades', stock: 15, goal: 30, unitCost: 20, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i5', orgId: 'arocha-1', name: 'Harina PAN 1kg', category: 'Alimentos', unit: 'paquetes', stock: 25, goal: 120, unitCost: 1.1, gramsPerUnit: 1000, parish: 'Petare' },
  { id: 'i6', orgId: 'arocha-1', name: 'Atún en lata', category: 'Alimentos', unit: 'latas', stock: 30, goal: 150, unitCost: 1.3, gramsPerUnit: 140, parish: 'Petare', expiryDate: '2026-07-12' },
  { id: 'i7', orgId: 'arocha-1', name: 'Sardinas en lata', category: 'Alimentos', unit: 'latas', stock: 12, goal: 100, unitCost: 1, gramsPerUnit: 120, parish: 'Petare', expiryDate: '2026-09-30' },
  { id: 'i8', orgId: 'arocha-1', name: 'Arroz 1kg', category: 'Alimentos', unit: 'paquetes', stock: 20, goal: 100, unitCost: 1, gramsPerUnit: 1000, parish: 'Petare' },
  { id: 'i9', orgId: 'arocha-1', name: 'Lentejas', category: 'Alimentos', unit: 'paquetes', stock: 4, goal: 60, unitCost: 1.4, gramsPerUnit: 500, parish: 'La Dolorita' },
  { id: 'i10', orgId: 'arocha-1', name: 'Pasta 1kg', category: 'Alimentos', unit: 'paquetes', stock: 18, goal: 80, unitCost: 0.9, gramsPerUnit: 1000, parish: 'Petare' },
  { id: 'i11', orgId: 'arocha-1', name: 'Salsa de tomate', category: 'Alimentos', unit: 'unidades', stock: 8, goal: 60, unitCost: 1.1, gramsPerUnit: 400, parish: 'Petare' },
  { id: 'i12', orgId: 'arocha-1', name: 'Pollo', category: 'Alimentos', unit: 'kg', stock: 6, goal: 40, unitCost: 3.5, gramsPerUnit: 1000, parish: 'Petare' },
  { id: 'i13', orgId: 'arocha-1', name: 'Legumbres/Verduras', category: 'Alimentos', unit: 'kg', stock: 5, goal: 40, unitCost: 1.8, gramsPerUnit: 1000, parish: 'Caucagüita' },
  { id: 'i14', orgId: 'arocha-1', name: 'Aceite vegetal', category: 'Alimentos', unit: 'litros', stock: 3, goal: 20, unitCost: 2.5, gramsPerUnit: 1000, parish: 'Petare' },
  { id: 'i15', orgId: 'arocha-1', name: 'Mantequilla', category: 'Alimentos', unit: 'unidades', stock: 2, goal: 15, unitCost: 2, gramsPerUnit: 500, parish: 'Petare' },
  { id: 'i16', orgId: 'arocha-1', name: 'Sal', category: 'Alimentos', unit: 'kg', stock: 4, goal: 10, unitCost: 0.5, gramsPerUnit: 1000, parish: 'Petare' },
  { id: 'i17', orgId: 'arocha-1', name: 'Paracetamol 500mg', category: 'Medicinas', unit: 'cajas', stock: 2, goal: 20, unitCost: 3, gramsPerUnit: 0, parish: 'Leoncio Martínez', expiryDate: '2026-07-08' },
  { id: 'i18', orgId: 'arocha-1', name: 'Nebulizadores', category: 'Insumos médicos', unit: 'unidades', stock: 1, goal: 4, unitCost: 25, gramsPerUnit: 0, parish: 'Leoncio Martínez' },
  { id: 'i19', orgId: 'arocha-1', name: 'Pañales (paquete)', category: 'Bebés', unit: 'paquetes', stock: 6, goal: 40, unitCost: 6, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i20', orgId: 'arocha-1', name: 'Jabón líquido 1L', category: 'Higiene', unit: 'litros', stock: 4, goal: 20, unitCost: 2, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i21', orgId: 'arocha-1', name: 'Hojas blancas (resma)', category: 'Juguetes', unit: 'paquetes', stock: 1, goal: 5, unitCost: 4, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i22', orgId: 'arocha-1', name: 'Colores (caja x12)', category: 'Juguetes', unit: 'cajas', stock: 3, goal: 15, unitCost: 2.5, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i23', orgId: 'arocha-1', name: 'Toallas sanitarias (paq.)', category: 'Higiene', unit: 'paquetes', stock: 4, goal: 30, unitCost: 2, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i24', orgId: 'arocha-1', name: 'Fórmula infantil (lata)', category: 'Bebés', unit: 'latas', stock: 2, goal: 12, unitCost: 8, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i25', orgId: 'arocha-1', name: 'Velas (paquete)', category: 'Energía/Gas', unit: 'paquetes', stock: 3, goal: 15, unitCost: 1, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i26', orgId: 'arocha-1', name: 'Linternas', category: 'Energía/Gas', unit: 'unidades', stock: 2, goal: 8, unitCost: 4, gramsPerUnit: 0, parish: 'Petare' },
  { id: 'i27', orgId: 'arocha-1', name: 'Baterías AA (paq. x4)', category: 'Energía/Gas', unit: 'paquetes', stock: 3, goal: 12, unitCost: 3, gramsPerUnit: 0, parish: 'Petare' },
];

// ---- Requerimientos ----
export const mockRequirements = [
  { id: 'r1', orgId: 'arocha-1', item: 'Botellones de agua potable 5L', qty: 50, cost: 100, urgency: 'Crítico', parish: 'Petare', status: 'Pendiente', date: '1 jul. 2026', createdBy: 'sistema' },
  { id: 'r2', orgId: 'arocha-1', item: 'Nebulizadores', qty: 3, cost: 75, urgency: 'Crítico', parish: 'Leoncio Martínez', status: 'En camino', date: '1 jul. 2026', createdBy: 'sistema' },
  { id: 'r3', orgId: 'arocha-1', item: 'Pañales (paquete)', qty: 34, cost: 204, urgency: 'Alto', parish: 'Petare', status: 'Pendiente', date: '1 jul. 2026', createdBy: 'sistema' },
];

// ---- Recetas de contingencia (gramos POR PERSONA) ----
export const RECIPES = [
  { id: 'rec1', name: 'Arepa con atún o sardina', ingredients: [
    { name: 'Harina PAN 1kg', grams: 80 }, { name: 'Atún en lata', grams: 50 }, { name: 'Sal', grams: 2 } ] },
  { id: 'rec2', name: 'Arroz con lentejas o caraotas', ingredients: [
    { name: 'Arroz 1kg', grams: 80 }, { name: 'Lentejas', grams: 60 }, { name: 'Aceite vegetal', grams: 5 }, { name: 'Sal', grams: 2 } ] },
  { id: 'rec3', name: 'Pasta con salsa de tomate y atún', ingredients: [
    { name: 'Pasta 1kg', grams: 80 }, { name: 'Salsa de tomate', grams: 40 }, { name: 'Atún en lata', grams: 50 }, { name: 'Sal', grams: 2 } ] },
  { id: 'rec4', name: 'Sopa de pollo de contingencia', ingredients: [
    { name: 'Pollo', grams: 80 }, { name: 'Legumbres/Verduras', grams: 150 }, { name: 'Sal', grams: 3 } ] },
  { id: 'rec5', name: 'Bollitos de maíz con mantequilla', ingredients: [
    { name: 'Harina PAN 1kg', grams: 80 }, { name: 'Mantequilla', grams: 15 }, { name: 'Sal', grams: 2 } ] },
];

// ---- Tasas de consumo de aseo ----
export const HYGIENE_RATES = [
  { item: 'Bolsas de basura negras (paq. x10)', per: 'people', people: 15, qtyPerWeek: 1, rule: '1 paquete / 15 personas / semana' },
  { item: 'Cloro concentrado 1L', per: 'people', people: 8, qtyPerWeek: 1, rule: '1 litro / 8 personas / semana' },
  { item: 'Jabón líquido 1L', per: 'people', people: 12, qtyPerWeek: 1, rule: '1 litro / 12 personas / semana' },
  { item: 'Pañales (paquete)', per: 'toddler', qtyPerWeek: 1, rule: '1 paquete / semana por niño ≤ 3 años' },
  { item: 'Toallas sanitarias (paq.)', per: 'women', qtyPerWeek: 0.25, rule: '1 paquete / mes por mujer 12-50 años' },
];

// ---- Planificador ----
export const mockPlanner = {
  'Lunes|Almuerzo': { recipeId: 'rec2' },
  'Martes|Desayuno': { recipeId: 'rec1' },
};

// ---- Actividades recreativas (con asistencia infantil) ----
export const mockActivities = [
  { id: 'a1', orgId: 'arocha-1', title: 'Taller de dibujo', day: 'Lunes', time: '10:00 a. m.', kind: 'Infantil', materials: [{ name: 'Hojas blancas (resma)', qty: 1 }, { name: 'Colores (caja x12)', qty: 3 }], attendance: {} },
  { id: 'a2', orgId: 'arocha-1', title: 'Juegos deportivos', day: 'Miércoles', time: '04:00 p. m.', kind: 'Infantil', materials: [], attendance: {} },
  { id: 'a3', orgId: 'arocha-1', title: 'Círculo de apoyo para adultos', day: 'Jueves', time: '05:00 p. m.', kind: 'Adultos', materials: [], attendance: {} },
  { id: 'a4', orgId: 'arocha-1', title: 'Cine foro infantil', day: 'Viernes', time: '05:00 p. m.', kind: 'Infantil', materials: [], attendance: {} },
];

// ---- Habitabilidad del colegio ----
export const mockHabitability = {
  waterTankPct: 60,
  nextCistern: '',
  gasFull: 2,
  gasEmpty: 3,
  gasDaysPerTank: 5,
  bathrooms: [
    { id: 'b1', name: 'Baño 1 (planta baja)', status: 'Operativo', note: '' },
    { id: 'b2', name: 'Baño 2 (planta alta)', status: 'Operativo', note: '' },
    { id: 'd1', name: 'Ducha 1', status: 'Operativo', note: '' },
    { id: 'd2', name: 'Ducha 2', status: 'Dañado', note: 'Fuga de agua' },
  ],
};

// ---- Activos / prestamos ----
export const mockAssets = [
  { id: 'as1', orgId: 'arocha-1', name: 'Nebulizador 1', status: 'Disponible', borrowedBy: null, borrowedAt: null },
  { id: 'as2', orgId: 'arocha-1', name: 'Licuadora de Cocina', status: 'Disponible', borrowedBy: null, borrowedAt: null },
  { id: 'as3', orgId: 'arocha-1', name: 'Balón de Fútbol', status: 'Disponible', borrowedBy: null, borrowedAt: null },
  { id: 'as4', orgId: 'arocha-1', name: 'Caja de Herramientas', status: 'Disponible', borrowedBy: null, borrowedAt: null },
];
