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
  { id: 'Hortalizas y Verduras', icon: '🥔' },
  { id: 'Comida preparada', icon: '🍲' },
  { id: 'Medicinas', icon: '💊' },
  { id: 'Insumos médicos', icon: '🩺' },
  { id: 'Higiene', icon: '🧼' },
  { id: 'Limpieza', icon: '🧹' },
  { id: 'Químicos y Detergentes', icon: '🛢️' },
  { id: 'Contenedores y Desechos', icon: '🗑️' },
  { id: 'Artículos Personales', icon: '🎒' },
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
export const ENTES = ['CORPOELEC', 'Concejo Municipal', 'Donación China', 'Funsasen', 'FUNSASEN', 'FASMEE - MPPEE', 'Viejo Almacén', 'Venezuela Productiva', 'Fundación Brendi', 'Bodegón Petare C.A.', 'Otro'];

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
// Empleabilidad y habilidades (para el backoffice: empleabilidad externa, brigadas)
export const EMPLOYMENT = ['No aplica', 'Empleo fijo', 'Buscando empleo', 'Diligencias', 'Trabajo interno', 'Sin empleo'];
export const SKILL_CLUSTERS = ['WASH / Construcción', 'Alimentación / Logística', 'Salud / Cuidados', 'Administración / Datos', 'Sin experiencia técnica'];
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
  state: 'Miranda', municipality: 'Sucre',
  serialNumber: opts.serialNumber || '',
});

export const mockInventory = [
  // === Donación China (04/07) ===
  item('Papel higiénico (rollos)', 'Higiene', 'rollos', 336, { ente: 'Donación China' }),
  item('Refresco 2L', 'Alimentos', 'botellas', 30, { ente: 'Donación China' }),
  item('Arroz (paquete 1kg)', 'Alimentos', 'paquetes', 96, { ente: 'Donación China', gpu: 1000 }),
  item('Harina Juana (paquete 1kg)', 'Alimentos', 'paquetes', 120, { ente: 'Donación China', gpu: 1000 }),
  item('Agua mineral', 'Alimentos', 'litros', 7, { ente: 'Donación China' }),

  // === CORPOELEC — Nota de Entrega 2026-215 / 2026-216 (bienes del estado) ===
  item('Juegos de sábanas individuales', 'Artículos Personales', 'juegos', 50, { ente: 'CORPOELEC', nota: '2026-215/216' }),
  item('Toallas de baño', 'Artículos Personales', 'unidades', 50, { ente: 'CORPOELEC', nota: '2026-215/216' }),
  item('Lavadora/secadora Daewoo 9kg', 'Electrodomésticos', 'unidades', 4, { ente: 'CORPOELEC', state: true, nota: '2026-215/216' }),
  item('Papel higiénico (bulto)', 'Higiene', 'bultos', 5, { ente: 'CORPOELEC', nota: '2026-215/216' }),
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
  item('Cloro 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Desinfectante 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Desengrasante 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Jabón líquido 3.75L (garrafa)', 'Limpieza', 'garrafas', 4, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Cepillos de barrer', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Palos de escoba', 'Limpieza', 'unidades', 48, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Palas recogedoras', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Haraganes (Súper)', 'Limpieza', 'unidades', 12, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Paños amarillos', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Coletos', 'Limpieza', 'unidades', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Papel sanitario (rollos)', 'Higiene', 'rollos', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Bolsas blancas para papelera', 'Limpieza', 'unidades', 1000, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Bolsas negras grandes 40x100 (paq.)', 'Limpieza', 'paquetes', 5, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Carpetas amarillas oficio', 'Oficina', 'unidades', 1000, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Carpetas amarillas carta', 'Oficina', 'unidades', 1000, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Carpetas marrones', 'Oficina', 'unidades', 1000, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Bolígrafos azules', 'Oficina', 'unidades', 60, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Bolígrafos negros', 'Oficina', 'unidades', 60, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Marcadores de pizarra negros', 'Oficina', 'unidades', 48, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Marcadores de pizarra rojos', 'Oficina', 'unidades', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Marcadores de pizarra azules', 'Oficina', 'unidades', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Marcadores de pizarra verdes', 'Oficina', 'unidades', 24, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Ganchos para carpetas', 'Oficina', 'unidades', 500, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Engrapadoras', 'Oficina', 'unidades', 2, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Cajas de grapas', 'Oficina', 'cajas', 4, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Cintas de embalaje', 'Oficina', 'unidades', 18, { ente: 'CORPOELEC', nota: 's/n' }),
  item('Resmas de papel carta', 'Oficina', 'resmas', 10, { ente: 'CORPOELEC', nota: 's/n (caja 5000 hojas)' }),
  item('Sillas de colores', 'Mobiliario', 'unidades', 40, { ente: 'CORPOELEC', state: true, nota: 's/n (15 verdes, 15 azules, 10 marrones)' }),

  // === Concejo Municipal (vía Marcos) ===
  item('Cloro Kris', 'Limpieza', 'unidades', 12, { ente: 'Concejo Municipal', nota: 'vía Marcos' }),
  item('Desinfectante Kris (lavanda/floral)', 'Limpieza', 'unidades', 12, { ente: 'Concejo Municipal', nota: '6 lavanda / 6 floral' }),
  item('Cepillos', 'Limpieza', 'unidades', 6, { ente: 'Concejo Municipal', nota: 'vía Marcos' }),
  item('Palos de escoba (Concejo)', 'Limpieza', 'unidades', 6, { ente: 'Concejo Municipal', nota: 'vía Marcos' }),
  item('Coletos (Concejo)', 'Limpieza', 'unidades', 6, { ente: 'Concejo Municipal', nota: 'vía Marcos' }),
  item('Bolsas negras (Concejo)', 'Limpieza', 'unidades', 48, { ente: 'Concejo Municipal', nota: 'vía Marcos' }),

  // === Comedor — Funsasen / Venezuela Productiva ===
  item('Mesas de comedor', 'Mobiliario', 'unidades', 11, { ente: 'Venezuela Productiva', state: true, nota: 'Comedor - Funsasen' }),
  item('Bancos de comedor', 'Mobiliario', 'unidades', 19, { ente: 'Venezuela Productiva', state: true, nota: 'Comedor - Funsasen' }),
  item('Ventiladores de pared', 'Electrodomésticos', 'unidades', 5, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Televisor (comedor)', 'Electrodomésticos', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Filtro de agua (comedor)', 'Electrodomésticos', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Carrito de transporte de bandejas (acero, 15 bandejas)', 'Mobiliario', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Reloj de pared', 'Mobiliario', 'unidades', 1, { ente: 'Funsasen', state: true, nota: 'Comedor' }),
  item('Lámparas de iluminación', 'Iluminación', 'unidades', 12, { ente: 'Funsasen', state: true, nota: 'Comedor - operativas' }),

  // === Habilitación de Consultorio Médico — FASMEE - MPPEE (02/07/2026) ===
  // Mobiliario y Equipos Médicos (Bienes del Estado)
  item('Camilla clínica', 'Mobiliario', 'unidades', 2, { ente: 'FASMEE - MPPEE', state: true, nota: 'Habilitación Consultorio' }),
  item('Silla de ruedas (Adulto/Pediátrica)', 'Mobiliario', 'unidades', 2, { ente: 'FASMEE - MPPEE', state: true, nota: 'Habilitación Consultorio' }),
  item('Parabán médico', 'Mobiliario', 'unidades', 3, { ente: 'FASMEE - MPPEE', state: true, nota: 'Habilitación Consultorio' }),
  item('Tensiómetro', 'Insumos médicos', 'unidades', 1, { ente: 'FASMEE - MPPEE', state: true, nota: 'Habilitación Consultorio' }),
  item('Nebulizador', 'Insumos médicos', 'unidades', 1, { ente: 'FASMEE - MPPEE', state: true, nota: 'Habilitación Consultorio' }),

  // Material Médico-Quirúrgico
  item('Jeringas (20ml y 5ml)', 'Insumos médicos', 'unidades', 350, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Cánulas y Catéteres', 'Insumos médicos', 'unidades', 150, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Macrogotero', 'Insumos médicos', 'unidades', 10, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Solución Cloruro de Sodio', 'Insumos médicos', 'unidades', 50, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Esponja de gasa estéril (sobre)', 'Insumos médicos', 'unidades', 100, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Guantes quirúrgicos (caja de 50)', 'Insumos médicos', 'cajas', 1, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Vendas elásticas (caja de 20)', 'Insumos médicos', 'cajas', 1, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Micropore', 'Insumos médicos', 'unidades', 6, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Mascarilla de nebulización', 'Insumos médicos', 'unidades', 15, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Alcohol antiséptico 70% (galón)', 'Limpieza', 'galones', 1, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Agua Oxigenada (galón)', 'Insumos médicos', 'galones', 1, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Desinfectante hospitalario Zero Bac (galón)', 'Limpieza', 'galones', 1, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),

  // Medicamentos
  item('Acetaminofén (650mg y 500mg)', 'Medicinas', 'cajas', 60, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Ibuprofeno (Pediátrico / suspensión)', 'Medicinas', 'frascos', 25, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Ketoprofeno 50mg', 'Medicinas', 'cajas', 10, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Diclofenac 50mg', 'Medicinas', 'cajas', 7, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Dipirona 2ml', 'Medicinas', 'ampollas', 10, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Ibutan 200mg/5ml', 'Medicinas', 'frascos', 3, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Captopril 25mg', 'Medicinas', 'cajas', 40, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Clonipres 0.150mg', 'Medicinas', 'cajas', 10, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Desloratadina 5mg', 'Medicinas', 'cajas', 20, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Salbutamol / Salburol', 'Medicinas', 'unidades', 7, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Dexametasona', 'Medicinas', 'ampollas', 20, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Decobel', 'Medicinas', 'cajas', 7, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Omeprazol 20mg', 'Medicinas', 'cajas', 12, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Tiocolchicosido 4mg/2ml', 'Medicinas', 'ampollas', 10, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),
  item('Hidrocortisona 500mg', 'Medicinas', 'viales', 1, { ente: 'FASMEE - MPPEE', nota: 'Habilitación Consultorio' }),

  // === FUNSASEN / Comedor (04/07/2026) ===
  item('Pollo picado (bolsa)', 'Alimentos', 'bolsas', 6, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 3000 }), // 3kg
  item('Mortadela (pieza)', 'Alimentos', 'piezas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 2000 }), // 2kg
  item('Jamón (pieza)', 'Alimentos', 'piezas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 5000 }), // 5kg
  item('Queso Duro (caja)', 'Alimentos', 'cajas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 2500 }), // 2.5kg
  item('Queso Amarillo (pieza)', 'Alimentos', 'piezas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 2500 }), // 2.5kg
  item('Queso Mozzarella (panela)', 'Alimentos', 'panelas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 2500 }), // 2.5kg
  item('Yuca (kg)', 'Hortalizas y Verduras', 'kg', 15, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Ñame (kg)', 'Hortalizas y Verduras', 'kg', 15, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Ocumo (kg)', 'Hortalizas y Verduras', 'kg', 10, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Calabacín (cesta)', 'Hortalizas y Verduras', 'cestas', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 15000 }),
  item('Pimentón (cesta)', 'Hortalizas y Verduras', 'cestas', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 15000 }),
  item('Plátano (cesta)', 'Hortalizas y Verduras', 'cestas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 15000 }),
  item('Papa (cesta)', 'Hortalizas y Verduras', 'cestas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 15000 }),
  item('Zanahoria (cesta)', 'Hortalizas y Verduras', 'cestas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 15000 }),
  item('Cebolla (cesta)', 'Hortalizas y Verduras', 'cestas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 15000 }),
  item('Cebollín (cesta)', 'Hortalizas y Verduras', 'cestas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 15000 }),
  item('Cilantro (kg)', 'Hortalizas y Verduras', 'kg', 3, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Pulpa de fruta (kg)', 'Hortalizas y Verduras', 'kg', 20, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Lentejas (kg)', 'Alimentos', 'kg', 20, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Arroz (bulto)', 'Alimentos', 'bultos', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 24000 }),
  item('Pasta Corta (bulto)', 'Alimentos', 'bultos', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 12000 }),
  item('Harina de Maíz (bulto)', 'Alimentos', 'bultos', 4, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 20000 }),
  item('Leche en polvo (bulto)', 'Alimentos', 'bultos', 3, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 10000 }),
  item('Mantequilla (caja)', 'Alimentos', 'cajas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 10000 }),
  item('Azúcar (bulto)', 'Alimentos', 'bultos', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 20000 }),
  item('Papelón (bulto)', 'Alimentos', 'bultos', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 24000 }),
  item('Café (kg)', 'Alimentos', 'kg', 12, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Aceite comestible (caja)', 'Alimentos', 'cajas', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 12000 }),
  item('Sal (bulto)', 'Alimentos', 'bultos', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 20000 }),
  item('Cubito de caldo (kg)', 'Alimentos', 'kg', 3, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Carmencita (kg)', 'Alimentos', 'kg', 3, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Color de cocina (kg)', 'Alimentos', 'kg', 3, { goal: 1, ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Pasta de Tomate', 'Alimentos', 'unidades', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 1000 }),
  item('Salsa de Tomate (galón)', 'Alimentos', 'galones', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 3800 }),
  item('Salsa de Ajo (galón)', 'Alimentos', 'galones', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 3800 }),
  item('Salsa de Soya (galón)', 'Alimentos', 'galones', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 3800 }),
  item('Vinagre (galón)', 'Alimentos', 'galones', 2, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 3800 }),
  item('Viandas desechables', 'Oficina', 'bultos', 2, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Vasos plásticos grandes', 'Higiene', 'paquetes', 10, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Tenedores desechables', 'Mobiliario', 'cajas', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Servilletas', 'Higiene', 'bultos', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Bebida Konga (caja)', 'Alimentos', 'cajas', 1, { ente: 'FUNSASEN', nota: 'Comedor', gpu: 10000 }),
  item('Gorros de cocina', 'Higiene', 'paquetes', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Guantes de cocina', 'Higiene', 'cajas', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Bolsas Blancas (bulto)', 'Limpieza', 'bultos', 3, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Bolsas Negras (bulto)', 'Limpieza', 'bultos', 2, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Esponjas de fregar', 'Limpieza', 'unidades', 8, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Jabón líquido (galón)', 'Limpieza', 'galones', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Cloro (galón)', 'Limpieza', 'galones', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Desinfectante (galón)', 'Limpieza', 'galones', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Cepillos de fregar', 'Limpieza', 'unidades', 2, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Palas de limpieza', 'Limpieza', 'unidades', 2, { ente: 'FUNSASEN', nota: 'Comedor' }),
  item('Haragán de fregar', 'Limpieza', 'unidades', 1, { ente: 'FUNSASEN', nota: 'Comedor' }),

  // === Viejo Almacén (04/07/2026) ===
  item('Cloro (cuñete 20L)', 'Químicos y Detergentes', 'cuñetes', 3, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878', gpu: 20000 }),
  item('Lavaplatos (cuñete 20L)', 'Químicos y Detergentes', 'cuñetes', 3, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878', gpu: 20000 }),
  item('Desengrasante (cuñete 20L)', 'Químicos y Detergentes', 'cuñetes', 3, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878', gpu: 20000 }),
  item('Aromatizante (cuñete 20L)', 'Químicos y Detergentes', 'cuñetes', 3, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878', gpu: 20000 }),
  item('Detergente Titan en polvo (20kg)', 'Químicos y Detergentes', 'sacos', 5, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878', gpu: 20000 }),
  item('Ambientador Glade aerosol', 'Químicos y Detergentes', 'unidades', 30, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Escobas (sin palo)', 'Limpieza', 'unidades', 30, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Haraganes (sin palo)', 'Limpieza', 'unidades', 30, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Palas plásticas grandes (con palo)', 'Limpieza', 'unidades', 30, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Palos de madera forrados', 'Limpieza', 'unidades', 60, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Coletos grandes', 'Limpieza', 'unidades', 30, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Paños amarillos', 'Limpieza', 'unidades', 50, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Contenedor para agua (150L)', 'Contenedores y Desechos', 'unidades', 10, { ente: 'Viejo Almacén', state: true, nota: 'Facturas 00010880/10878', gpu: 150000 }),
  item('Pipote con tapa (50L)', 'Contenedores y Desechos', 'unidades', 20, { ente: 'Viejo Almacén', state: true, nota: 'Facturas 00010880/10878', gpu: 50000 }),
  item('Papelera (23.5L)', 'Contenedores y Desechos', 'unidades', 30, { ente: 'Viejo Almacén', state: true, nota: 'Facturas 00010880/10878', gpu: 23500 }),
  item('Bolsas negras (40kg x100)', 'Limpieza', 'paquetes', 5, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Bolsas negras (30kg x200)', 'Limpieza', 'paquetes', 3, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),
  item('Papel higiénico (bulto)', 'Higiene', 'bultos', 5, { ente: 'Viejo Almacén', nota: 'Facturas 00010880/10878' }),

  // === Fundación Brendi — Refugio Petare Arocha (04/07/2026) ===
  // 1. Vajilla y Servicio de Comedor
  item('Menajes (platos/bandejas de comida)', 'Mobiliario', 'unidades', 60, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Vasos', 'Mobiliario', 'unidades', 60, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Soperas', 'Mobiliario', 'unidades', 60, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Jarras plásticas con 4 vasos', 'Mobiliario', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Juegos de cucharillas (12 uds)', 'Mobiliario', 'juegos', 5, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Juegos de tenedores (12 uds)', 'Mobiliario', 'juegos', 5, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Juegos de cuchillos (12 uds)', 'Mobiliario', 'juegos', 5, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Porta cubiertos', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),

  // 2. Equipos Mayor, Conservación y Almacenamiento
  item('Hielera de 45 kg', 'Electrodomésticos', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Licuadora de 1.5 lts', 'Electrodomésticos', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Filtro purificador de agua', 'Electrodomésticos', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Carrito de bandejas', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Escurridor de bandejas', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),

  // 3. Ollas y Cocción
  item('Olla de presión de 9 lts', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Caldero de aluminio grande', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Caldero de aluminio pequeño', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Encendedor de gas', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),

  // 4. Utensilios de Preparación y Corte
  item('Cuchillo grande', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Cuchillo pequeño', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Tabla de picar (50x35)', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Espátulas triangulares multiusos', 'Mobiliario', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Tenedores de tres puntas grandes', 'Mobiliario', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Cuchara grande de metal', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Pinza grande', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Pinza pequeña', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Batidor de globo', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Pelador de papas', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Exprimidor de limones', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Rallo', 'Mobiliario', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Coladores de café', 'Mobiliario', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),

  // 5. Contenedores y Logística de Agua
  item('Bañeras', 'Contenedores y Desechos', 'unidades', 10, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Poncheras', 'Contenedores y Desechos', 'unidades', 10, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Tobos de 14 lts', 'Contenedores y Desechos', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Tobo de 85 lts', 'Contenedores y Desechos', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Tobo de 150 lts', 'Contenedores y Desechos', 'unidades', 1, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),

  // 6. Mantenimiento, Limpieza e Higiene
  item('Esponjas de fregar (Fundación Brendi)', 'Limpieza', 'unidades', 24, { ente: 'Fundación Brendi', nota: 'Refugio Petare' }),
  item('Esponjas de brillo', 'Limpieza', 'unidades', 12, { ente: 'Fundación Brendi', nota: 'Refugio Petare' }),
  item('Escobas (Fundación Brendi)', 'Limpieza', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Haraganes (Fundación Brendi)', 'Limpieza', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),
  item('Mopas de trapear', 'Limpieza', 'unidades', 2, { ente: 'Fundación Brendi', state: true, nota: 'Refugio Petare' }),

  // === Donación Nueva de CORPOELEC ===
  item('Colchones (CORPOELEC)', 'Colchonetas', 'unidades', 96, { ente: 'CORPOELEC', state: true, nota: 'Donación Nueva' }),
  item('Literas (CORPOELEC)', 'Mobiliario', 'unidades', 28, { ente: 'CORPOELEC', state: true, nota: 'Donación Nueva' }),
  item('Juegos de sábanas (CORPOELEC)', 'Artículos Personales', 'juegos', 56, { ente: 'CORPOELEC', state: true, nota: 'Donación Nueva' }),
  item('Almohadas (CORPOELEC)', 'Artículos Personales', 'unidades', 56, { ente: 'CORPOELEC', state: true, nota: 'Donación Nueva' }),

  // === Donación Nueva de Concejo Municipal ===
  item('Ventiladores de pedestal Fortunne', 'Electrodomésticos', 'unidades', 3, { ente: 'Concejo Municipal', state: true, nota: 'Donación Pedestal' }),
  item('Bases articuladas para TV (Newkool NK117B2)', 'Mobiliario', 'unidades', 2, { ente: 'Concejo Municipal', state: true, nota: 'NK117B2' }),

  // === Donación Bodegón Petare C.A. ===
  item('Cepillos Sanibal para W.C. (Palma)', 'Limpieza', 'unidades', 10, { ente: 'Bodegón Petare C.A.', nota: 'Factura N° 00018349' }),
];

// ---- Requerimientos (limpio) ----
export const mockRequirements = [];

// ---- Recetas de contingencia (gramos POR PERSONA) ----
export const RECIPES = [
  { id: 'rec1', name: 'Arepa sola (Harina Juana)', ingredients: [
    { name: 'Harina Juana (paquete 1kg)', grams: 80 }, { name: 'Sal', grams: 2 } ] },
  { id: 'rec2', name: 'Arroz blanco solo', ingredients: [
    { name: 'Arroz (paquete 1kg)', grams: 80 }, { name: 'Sal', grams: 2 } ] },
  { id: 'rec3', name: 'Hervido de Pollo con Verduras', ingredients: [
    { name: 'Pollo picado (bolsa)', grams: 100 },
    { name: 'Yuca (kg)', grams: 50 },
    { name: 'Ñame (kg)', grams: 50 },
    { name: 'Ocumo (kg)', grams: 30 },
    { name: 'Calabacín (cesta)', grams: 20 },
    { name: 'Papa (cesta)', grams: 30 },
    { name: 'Zanahoria (cesta)', grams: 20 },
    { name: 'Cebolla (cesta)', grams: 10 },
    { name: 'Cebollín (cesta)', grams: 10 },
    { name: 'Cilantro (kg)', grams: 5 },
    { name: 'Sal (bulto)', grams: 2 },
    { name: 'Cubito de caldo (kg)', grams: 2 }
  ] },
  { id: 'rec4', name: 'Lentejas Guisadas', ingredients: [
    { name: 'Lentejas (kg)', grams: 80 },
    { name: 'Cebolla (cesta)', grams: 10 },
    { name: 'Pimentón (cesta)', grams: 10 },
    { name: 'Salsa de Ajo (galón)', grams: 5 },
    { name: 'Aceite comestible (caja)', grams: 5 },
    { name: 'Sal (bulto)', grams: 2 },
    { name: 'Color de cocina (kg)', grams: 1 }
  ] },
  { id: 'rec5', name: 'Pasta con Pollo Desmechado', ingredients: [
    { name: 'Pasta Corta (bulto)', grams: 80 },
    { name: 'Pollo picado (bolsa)', grams: 80 },
    { name: 'Cebolla (cesta)', grams: 10 },
    { name: 'Pimentón (cesta)', grams: 10 },
    { name: 'Salsa de Tomate (galón)', grams: 15 },
    { name: 'Aceite comestible (caja)', grams: 5 },
    { name: 'Sal (bulto)', grams: 2 }
  ] },
  { id: 'rec6', name: 'Arepa con Queso Amarillo', ingredients: [
    { name: 'Harina de Maíz (bulto)', grams: 80 },
    { name: 'Queso Amarillo (pieza)', grams: 30 },
    { name: 'Mantequilla (caja)', grams: 5 },
    { name: 'Sal (bulto)', grams: 2 }
  ] },
  { id: 'rec7', name: 'Arepa con Queso Duro', ingredients: [
    { name: 'Harina de Maíz (bulto)', grams: 80 },
    { name: 'Queso Duro (caja)', grams: 30 },
    { name: 'Mantequilla (caja)', grams: 5 },
    { name: 'Sal (bulto)', grams: 2 }
  ] },
  { id: 'rec8', name: 'Yuca con Pollo Guisado', ingredients: [
    { name: 'Yuca (kg)', grams: 150 },
    { name: 'Pollo picado (bolsa)', grams: 100 },
    { name: 'Cebolla (cesta)', grams: 15 },
    { name: 'Pimentón (cesta)', grams: 15 },
    { name: 'Aceite comestible (caja)', grams: 5 },
    { name: 'Sal (bulto)', grams: 2 }
  ] },
  { id: 'rec9', name: 'Bebida de Papelón con Agua', ingredients: [
    { name: 'Papelón (bulto)', grams: 25 },
    { name: 'Agua mineral', grams: 250 }
  ] },
  { id: 'rec10', name: 'Bebida de Jugo Konga', ingredients: [
    { name: 'Bebida Konga (caja)', grams: 15 }
  ] },
  { id: 'rec11', name: 'Café Negro Guayoyo', ingredients: [
    { name: 'Café (kg)', grams: 7 },
    { name: 'Azúcar (bulto)', grams: 10 }
  ] },
  { id: 'rec12', name: 'Café con Leche', ingredients: [
    { name: 'Café (kg)', grams: 7 },
    { name: 'Leche en polvo (bulto)', grams: 10 },
    { name: 'Azúcar (bulto)', grams: 10 }
  ] }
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

// ---- Buzón de Atención (Quejas / Sugerencias) ----
export const mockComplaints = [
  {
    id: 'c1',
    createdAt: '2026-07-04T10:00:00Z',
    authorName: 'Anónimo',
    category: 'Infraestructura',
    urgency: 'Alta',
    description: 'Hay una gotera fuerte en el ala B que está mojando una de las colchonetas.',
    status: 'Pendiente',
    resolutionNotes: ''
  },
  {
    id: 'c2',
    createdAt: '2026-07-03T15:30:00Z',
    authorName: 'María Rodríguez',
    category: 'Convivencia',
    urgency: 'Media',
    description: 'El ruido en los pasillos después de las 10:00 PM no está dejando dormir a los niños.',
    status: 'En revisión',
    resolutionNotes: 'Se habló con los coordinadores de guardia para reforzar el horario de silencio.'
  },
  {
    id: 'c3',
    createdAt: '2026-07-02T08:00:00Z',
    authorName: 'Juan Pérez',
    category: 'Alimentación',
    urgency: 'Media',
    description: 'Falta agua potable fría en el comedor durante el almuerzo.',
    status: 'Resuelta',
    resolutionNotes: 'Se habilitó un botellón adicional con hielo en la mesa de servicio.'
  }
];
