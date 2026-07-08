// Mapa de compatibilidad: las vistas viejas (enlaces internos, deep-links del
// Dashboard/Footer, hashes guardados) siguen funcionando y abren la pestaña
// correcta dentro de la sección fusionada.
export const SECTION_OF = {
  census: 'personas',
  inventory: 'recursos', requirements: 'recursos', deliveries: 'recursos', fiscalizacion: 'recursos',
  recetas: 'cocina', planner: 'cocina', requisitions: 'cocina',
  wallet: 'finanzas', audit: 'finanzas',
  habitability: 'operacion', logbook: 'operacion', shifts: 'operacion',
  psicologia: 'bienestar', activities: 'bienestar', complaints: 'bienestar',
  roles: 'personal',
};

// Sección de nivel superior a la que pertenece una vista (o la propia vista si ya lo es).
export const sectionOf = (view) => SECTION_OF[view] || view;

// Secciones que un usuario "regular" (damnificado) puede ver.
export const REGULAR_SECTIONS = ['personas', 'recursos', 'cocina', 'operacion', 'bienestar'];
