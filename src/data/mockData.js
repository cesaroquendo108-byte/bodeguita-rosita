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
  { id: 'Pernocta', icon: '🛏️' },
  { id: 'Transporte', icon: '🚚' },
  { id: 'Otro', icon: '📦' },
];

export const URGENCIES = ['Crítica', 'Alta', 'Media', 'Baja'];

export const STATES = [
  'Distrito Capital',
  'Miranda',
  'La Guaira',
  'Aragua',
  'Carabobo',
  'Zulia',
  'Lara',
  'Anzoátegui',
  'Bolívar',
  'Táchira',
];

export const ORG_TYPES = ['Lugar Afectado', 'Hospital / C. Médico', 'Refugio', 'Voluntarios'];

export const mockOrganizations = [
  { id: '1', name: 'Comunidad el brillante', type: 'Lugar Afectado', verified: true, state: 'La Guaira', city: 'Maiquetia', address: 'Maiquetia, el brillante frente al puerto de la Guaira', contactName: 'Dicarla Ávila', contactPhone: '04120211009' },
  { id: '2', name: 'La Lucha - Urbanización', type: 'Lugar Afectado', verified: true, state: 'La Guaira', city: 'Catia La Mar', address: 'Avenida la armada, calle el puente, casa san miguel, sector la lucha', contactName: 'Raumary Ladera', contactPhone: '04124919997' },
  { id: '3', name: 'Ciudad Caribia', type: 'Lugar Afectado', verified: true, state: 'La Guaira', city: 'La Guaira', address: 'La terraza C1, Colegio, Ciudad CARIBIA', contactName: 'Yeline', contactPhone: '04141251260' },
  { id: '4', name: 'Mano abajo la playita', type: 'Lugar Afectado', verified: true, state: 'La Guaira', city: 'Catia La Mar', address: 'Mamo abajo la playita, la playa, La Guaira', contactName: 'Valeria nieto', contactPhone: '04241767047' },
  { id: '5', name: 'BarutaJuntos', type: 'Voluntarios', verified: true, state: 'Miranda', city: 'Caracas', address: 'Calle Colegio Americano callejón el pino', contactName: 'Cherley Aguilar', contactPhone: '04128269619' },
  { id: '6', name: 'CDI GUARACARUMBO', type: 'Hospital / C. Médico', verified: true, state: 'La Guaira', city: 'La guaira-Catia la mar', address: 'Av. la armada, una esquina de maiquetia', contactName: 'Mariangel Bastidas', contactPhone: '04226344068' },
  { id: '7', name: 'Centro Terapéutico del Dolor', type: 'Hospital / C. Médico', verified: true, state: 'Miranda', city: 'Colinas de Bello Monte', address: 'Colinas de Bello Monte, Caracas 1080, Distrito Capital', contactName: 'José Luis Zuleta', contactPhone: '+58 422-7776597' },
  { id: '8', name: 'Chato candela', type: 'Voluntarios', verified: true, state: 'Distrito Capital', city: 'Caracas', address: '23 de enero, zona F, bloque 42, al lado del colegio divino maestro', contactName: 'Cristina Hernandez', contactPhone: '04243566133' },
  { id: '9', name: 'A.C Don Bosco Hoy', type: 'Voluntarios', verified: true, state: 'Miranda', city: 'Caracas', address: 'Entre 6ta y 7ma Transversal de Altamira con Av San Juan Bosco. Colegio Don Bosco', contactName: 'Prof. Juan Graterol', contactPhone: '04141100328' },
  { id: '10', name: 'Fundación huellas al corazón', type: 'Refugio', verified: true, state: 'Distrito Capital', city: 'Caracas', address: 'Av. Eduardo blanco, sección las palmas de la urb. San Bernardino', contactName: 'Jesús', contactPhone: '+58 412-4236901' },
];

export const mockNeeds = [
  { id: 'n1', title: 'Planta eléctrica de 3200W', category: 'Herramientas', urgency: 'Crítica', orgId: '5', received: 0, inTransit: 0, goal: 2, publishedAt: '1 jul. 2026, 09:54 p. m.' },
  { id: 'n2', title: 'Toldo de 3 x 3', category: 'Herramientas', urgency: 'Crítica', orgId: '5', received: 0, inTransit: 0, goal: 1, publishedAt: '1 jul. 2026, 09:54 p. m.' },
  { id: 'n3', title: 'VOLUNTARIOS RESCATE', category: 'Voluntarios', urgency: 'Crítica', orgId: '6', received: 0, inTransit: 4, goal: 15, publishedAt: '1 jul. 2026, 09:46 p. m.' },
  { id: 'n4', title: 'Agua, hielo y comida caliente EN PLAYA GRANDE', category: 'Alimentos', urgency: 'Crítica', orgId: '1', received: 0, inTransit: 0, goal: 10, publishedAt: '1 jul. 2026, 10:12 p. m.' },
  { id: 'n5', title: 'Transportar a voluntarios a la zona', category: 'Transporte', urgency: 'Crítica', orgId: '6', received: 0, inTransit: 0, goal: 3, publishedAt: '1 jul. 2026, 09:30 p. m.' },
  { id: 'n6', title: 'Ácido Fólico 10 mg tabletas', category: 'Medicinas', urgency: 'Crítica', orgId: '7', received: 0, inTransit: 0, goal: 30, publishedAt: '1 jul. 2026, 09:15 p. m.' },
  { id: 'n7', title: 'Kits para niños', category: 'Otro', urgency: 'Crítica', orgId: '8', received: 0, inTransit: 8, goal: 80, publishedAt: '1 jul. 2026, 07:11 p. m.' },
  { id: 'n8', title: 'Tablas de Madera', category: 'Herramientas', urgency: 'Crítica', orgId: '8', received: 0, inTransit: 0, goal: 170, publishedAt: '1 jul. 2026, 06:50 p. m.' },
  { id: 'n9', title: 'Repelente en splash y en crema', category: 'Otro', urgency: 'Crítica', orgId: '8', received: 0, inTransit: 0, goal: 170, publishedAt: '1 jul. 2026, 06:32 p. m.' },
  { id: 'n10', title: 'Medicina pediátrica', category: 'Medicinas', urgency: 'Crítica', orgId: '9', received: 20, inTransit: 17, goal: 102, publishedAt: '1 jul. 2026, 05:07 p. m.' },
  { id: 'n11', title: 'Bolsas negras grandes de basura', category: 'Higiene', urgency: 'Crítica', orgId: '9', received: 0, inTransit: 0, goal: 100, publishedAt: '1 jul. 2026, 05:07 p. m.' },
  { id: 'n12', title: 'Ropa para adultos', category: 'Ropa', urgency: 'Alta', orgId: '2', received: 1, inTransit: 1, goal: 8, publishedAt: '1 jul. 2026, 09:57 p. m.' },
  { id: 'n13', title: 'Toallas sanitarias', category: 'Higiene', urgency: 'Media', orgId: '10', received: 0, inTransit: 0, goal: 30, publishedAt: '1 jul. 2026, 10:38 a. m.' },
  { id: 'n14', title: 'Jabón para lavar ropa', category: 'Higiene', urgency: 'Media', orgId: '10', received: 0, inTransit: 0, goal: 5, publishedAt: '1 jul. 2026, 10:35 a. m.' },
];

export const EXTERIOR_INFO = {
  Argentina: {
    title: 'Ayuda desde Argentina',
    lines: [
      '📦 Centro de acopio verificado: Consulado de Venezuela en Buenos Aires — Luis María Campos 170 (lun-vie, 9:00 a 15:00).',
      '✈️ Envíos: aerolíneas con carga humanitaria exonerada hacia Maiquetía (consultar cupo con el consulado).',
      '💸 Aportes monetarios: cuentas puente verificadas de ONG aliadas (Cáritas Argentina — campaña Venezuela).',
      '📱 Contacto de coordinación: +54 11 4783-5205 (consulado).',
    ],
  },
  España: {
    title: 'Ayuda desde España',
    lines: [
      '📦 Centro de acopio verificado: Asociación Hispano-Venezolana, C/ Gran Vía 59, Madrid (lun-sab, 10:00 a 20:00).',
      '🚢 Navieras autorizadas con tarifa humanitaria: envíos puerta a puerta a La Guaira y Puerto Cabello.',
      '💸 Aportes monetarios: Cruz Roja Española — emergencia Venezuela (Bizum 33512).',
      '📱 Contacto de coordinación: +34 91 598 12 00.',
    ],
  },
  'Otro país': {
    title: 'Ayuda desde otros países',
    lines: [
      '🌐 Organismos internacionales activos: Cruz Roja Internacional, UNICEF Venezuela y Cáritas Internacional reciben aportes marcados "Emergencia Sismo Venezuela".',
      '📦 Envíos físicos: verifica couriers con ruta activa a Venezuela (la aduana exonera carga humanitaria declarada).',
      '📧 Escríbenos y te conectamos con el canal verificado más cercano: ayuda@ayudaencamino.org.',
    ],
  },
};

export const DEMO_ADMIN = {
  email: 'mama@refugio.org',
  password: 'refugio2026',
  orgId: '10',
};
