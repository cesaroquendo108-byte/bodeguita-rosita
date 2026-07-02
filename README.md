# Ayuda en Camino 📦

Plataforma de coordinación de ayuda humanitaria para la emergencia del terremoto en Venezuela, con **Sistema de Control Interno de Refugios** integrado.

## Módulos

**1. Plataforma pública**
- Inicio con mapa SVG interactivo de Venezuela (hotspots pulsantes por zona crítica) y estadísticas reactivas.
- Explorador de necesidades: filtros por categoría, urgencia, estado y búsqueda en vivo; barra de progreso tricolor (recibido / en camino / restante); modal de compromiso de donación.
- Directorio de organizaciones (lugares afectados, hospitales, refugios, voluntarios) con badges y verificación.
- Guía de ayuda desde el exterior (Argentina, España, otros países).
- Portal de acceso y registro de organizaciones.

**2. Control interno del refugio** (login demo: `mama@refugio.org` / `refugio2026`)
- CRUD de necesidades (crear, editar meta/urgencia, eliminar).
- Bitácora de donaciones "en camino" con botón **Confirmar Recepción** (mueve a recibido y alimenta el stock).
- Inventario físico agrupado por categoría con ajuste manual.

## Stack

- **Vite + React 18**, CSS vanilla con design tokens (`src/styles/variables.css`).
- **Persistencia local-first**: todo el estado vive en `localStorage` (hook `useLocalStorage`); al refrescar, los datos persisten. Sin backend.
- Tipografía **Outfit** (Google Fonts). Tema oscuro premium con glassmorphism.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # produccion -> dist/
```

## Despliegue

Listo para Vercel (incluye `vercel.json`): importa el repo en vercel.com, framework **Vite**, y despliega. Luego asocia tu dominio en Settings → Domains.

## Referencias

Las capturas de la interfaz original están en `referencias_sistema/`.
