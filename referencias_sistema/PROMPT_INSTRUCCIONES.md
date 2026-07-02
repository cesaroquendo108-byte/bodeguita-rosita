# ESPECIFICACIÓN DETALLADA Y PROMPT DE DESARROLLO - PLATAFORMA "AYUDA EN CAMINO"

Actúa como un Ingeniero Frontend Senior especializado en React. Tu tarea es construir un prototipo completo de alta fidelidad, interactivo, responsive y visualmente premium para la plataforma de coordinación de ayuda humanitaria **"Ayuda en Camino"** (para la emergencia de sismo en Venezuela), junto con un **Sistema de Control Interno de Refugios** simplificado.

---

## 🔗 Enlace Oficial y Referencias del Proyecto
Para que tengas el contexto completo y puedas analizar la estructura de la aplicación en vivo (inspeccionar estilos CSS, assets, flujos interactivos y jerarquías):
- **Sitio Web Oficial**: [ayudaencamino.com](https://ayudaencamino.com)

---

## 📂 Directorio de Referencias Visuales
El usuario te ha provisto las capturas de pantalla de la interfaz original. Las encontrarás en la carpeta local:
`c:\Users\cesar\Downloads\Proyecto refugio\referencias_sistema\`

Analiza estas imágenes junto con el sitio web oficial para comprender:
1. La tipografía limpia y espaciada (recomiendo usar `Outfit` o `Inter` de Google Fonts).
2. Los layouts de las grillas de necesidades y organizaciones.
3. Los estilos exactos de los componentes, colores de urgencia y badges de categorización.

---

## 🎨 Especificaciones del Sistema de Diseño (CSS Vanilla)

Debes implementar un archivo de variables globales (`variables.css`) con los siguientes tokens exactos basados en el análisis de las capturas y del sitio en vivo:

### Colores de Fondo y Contenedores
- **Fondo Global (Body)**: `#080b10` (Oscuro profundo y mate).
- **Fondo de Tarjetas / Modales**: `#111622` (Gris azulado oscuro).
- **Fondo de Contenedores Secundarios**: `#161d2a`.
- **Bordes de Tarjetas/Modales**: `1px solid #262d3d` (Delgados y sutiles).
- **Efecto de Cristal (Glassmorphism)**: `backdrop-filter: blur(12px); background: rgba(17, 22, 34, 0.85);`.

### Colores de Acento y Prioridades
- **Color Principal de Interacción (Dorado/Amarillo)**: `#ffcc00` (Hover de menús, botones de acción secundaria, textos destacados y selector activo).
- **Texto en Botón Dorado**: `#080b10` (Negro profundo para legibilidad).
- **Prioridad Crítica (Rojo)**:
  - Fondo de Badge/Borde: `rgba(255, 59, 48, 0.15)` con texto `#ff453a`.
  - Botón de Acción Crítica: Fondo `#e53935` (Rojo vivo) con texto blanco y hover de atenuación.
- **Prioridad Alta (Naranja)**:
  - Fondo de Badge/Borde: `rgba(255, 149, 0, 0.15)` con texto `#ff9f0a`.
  - Botón de Acción Alta: Fondo `#ff9500` con texto blanco.
- **Prioridad Media (Amarillo)**:
  - Fondo de Badge/Borde: `rgba(255, 204, 0, 0.15)` con texto `#ffd60a`.
  - Botón de Acción Media: Fondo `#ffcc00` con texto negro (`#080b10`).
- **Prioridad Baja (Verde)**:
  - Fondo de Badge/Borde: `rgba(48, 209, 88, 0.15)` con texto `#30d158`.

### Fuentes y Tipografía
- Cargar la fuente **Outfit** de Google Fonts:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
  ```
- **Estilo de Texto**: `font-family: 'Outfit', sans-serif;`
- **Jerarquía de Encabezados**:
  - Título Principal (Hero): `3rem` (Negrita, tipografía compacta).
  - Título de Sección: `1.8rem` (Seminegrita).
  - Título de Tarjetas: `1.2rem` (Seminegrita).
  - Cuerpo de texto / Dirección: `0.9rem` (Color `#98a2b3` para texto secundario).

---

## 📦 Datos Iniciales Completos para Carga Realista (`mockData.js`)

Para poblar el sistema y evitar placeholders genéricos, utiliza este conjunto exacto de datos extraídos directamente de las imágenes del usuario:

### 1. Lista de Organizaciones (`mockOrganizations`)
```javascript
export const mockOrganizations = [
  {
    id: "1",
    name: "Comunidad el brillante",
    type: "Lugar Afectado",
    needsCount: 25,
    verified: true,
    state: "La Guaira",
    city: "Maiquetia",
    address: "Maiquetia, el brillante frente al puerto de la Guaira",
    contactName: "Dicarla Ávila",
    contactPhone: "04120211009"
  },
  {
    id: "2",
    name: "La Lucha - Urbanización",
    type: "Lugar Afectado",
    needsCount: 14,
    verified: true,
    state: "La Guaira",
    city: "Catia La Mar",
    address: "Avenida la armada, calle el puente, casa san miguel, sector la lucha",
    contactName: "Raumary Ladera",
    contactPhone: "04124919997"
  },
  {
    id: "3",
    name: "Ciudad Caribia",
    type: "Lugar Afectado",
    needsCount: 12,
    verified: true,
    state: "La Guaira",
    city: "La Guaira",
    address: "La terraza C1, Colegio, Ciudad CARIBIA",
    contactName: "Yeline",
    contactPhone: "04141251260"
  },
  {
    id: "4",
    name: "Mano abajo la playita",
    type: "Lugar Afectado",
    needsCount: 11,
    verified: true,
    state: "La Guaira",
    city: "Catia La Mar",
    address: "Mamo abajo la playita, la playa, La Guaira",
    contactName: "Valeria nieto",
    contactPhone: "04241767047"
  },
  {
    id: "5",
    name: "BarutaJuntos",
    type: "Voluntarios",
    needsCount: 3,
    verified: true,
    state: "Miranda",
    city: "Caracas",
    address: "Calle Colegio Americano callejón el pino",
    contactName: "Cherley Aguilar",
    contactPhone: "04128269619"
  },
  {
    id: "6",
    name: "CDI GUARACARUMBO",
    type: "Hospital / C. Médico",
    needsCount: 4,
    verified: true,
    state: "La Guaira",
    city: "La guaira-Catia la mar",
    address: "Av. la armada, una esquina de maiquetia",
    contactName: "Mariangel Bastidas",
    contactPhone: "04226344068"
  },
  {
    id: "7",
    name: "Centro Terapéutico del Dolor",
    type: "Hospital / C. Médico",
    needsCount: 7,
    verified: true,
    state: "Miranda",
    city: "Colinas de Bello Monte",
    address: "Colinas de Bello Monte, Caracas 1080, Distrito Capital",
    contactName: "José Luis Zuleta",
    contactPhone: "+58 422-7776597"
  },
  {
    id: "8",
    name: "Chato candela",
    type: "Voluntarios",
    needsCount: 4,
    verified: true,
    state: "Distrito Capital",
    city: "Caracas",
    address: "23 de enero, zona F, bloque 42, al lado del colegio divino maestro",
    contactName: "Cristina Hernandez",
    contactPhone: "04243566133"
  },
  {
    id: "9",
    name: "A.C Don Bosco Hoy",
    type: "Voluntarios",
    needsCount: 2,
    verified: true,
    state: "Miranda",
    city: "Caracas",
    address: "Entre 6ta y 7ma Transversal de Altamira con Av San Juan Bosco. Colegio Don Bosco",
    contactName: "Prof. Juan Graterol",
    contactPhone: "04141100328"
  },
  {
    id: "10",
    name: "Fundación huellas al corazón",
    type: "Refugio",
    needsCount: 2,
    verified: true,
    state: "Distrito Capital",
    city: "Caracas",
    address: "Av. Eduardo blanco, sección las palmas de la ola urb. San...",
    contactName: "Jesús",
    contactPhone: "+58 412-4236901"
  }
];
```

### 2. Lista de Necesidades Activas (`mockNeeds`)
```javascript
export const mockNeeds = [
  {
    id: "n1",
    title: "Planta eléctrica de 3200W",
    category: "Herramientas",
    urgency: "Crítica",
    orgId: "5", // BarutaJuntos
    received: 0,
    inTransit: 0,
    goal: 2,
    publishedAt: "1 jul. 2026, 09:54 p. m."
  },
  {
    id: "n2",
    title: "Toldo de 3 x 3",
    category: "Herramientas",
    urgency: "Crítica",
    orgId: "5", // BarutaJuntos
    received: 0,
    inTransit: 0,
    goal: 1,
    publishedAt: "1 jul. 2026, 09:54 p. m."
  },
  {
    id: "n3",
    title: "VOLUNTARIOS RESCATE",
    category: "Voluntarios",
    urgency: "Crítica",
    orgId: "6", // CDI GUARACARUMBO
    received: 0,
    inTransit: 4,
    goal: 15,
    publishedAt: "1 jul. 2026, 09:46 p. m."
  },
  {
    id: "n4",
    title: "Agua, hielo y comida caliente EN PLAYA GRANDE",
    category: "Alimentos",
    urgency: "Crítica",
    orgId: "1", // Comunidad el brillante (simulado)
    received: 0,
    inTransit: 0,
    goal: 10,
    publishedAt: "1 jul. 2026, 10:12 p. m."
  },
  {
    id: "n5",
    title: "Transportar a voluntarios a la zona",
    category: "Transporte",
    urgency: "Crítica",
    orgId: "6", // CDI GUARACARUMBO
    received: 0,
    inTransit: 0,
    goal: 3,
    publishedAt: "1 jul. 2026, 09:30 p. m."
  },
  {
    id: "n6",
    title: "Ácido Fólico 10 mg tabletas",
    category: "Medicinas",
    urgency: "Crítica",
    orgId: "7", // Centro Terapéutico del Dolor
    received: 0,
    inTransit: 0,
    goal: 30,
    publishedAt: "1 jul. 2026, 09:15 p. m."
  },
  {
    id: "n7",
    title: "Kits para niños",
    category: "Otro",
    urgency: "Crítica",
    orgId: "8", // Chato candela
    received: 0,
    inTransit: 8,
    goal: 80,
    publishedAt: "1 jul. 2026, 07:11 p. m."
  },
  {
    id: "n8",
    title: "Tablas de Madera",
    category: "Herramientas",
    urgency: "Crítica",
    orgId: "8", // Chato candela
    received: 0,
    inTransit: 0,
    goal: 170,
    publishedAt: "1 jul. 2026, 06:50 p. m."
  },
  {
    id: "n9",
    title: "Repelente en splash y en crema",
    category: "Otro",
    urgency: "Crítica",
    orgId: "8", // Chato candela
    received: 0,
    inTransit: 0,
    goal: 170,
    publishedAt: "1 jul. 2026, 06:32 p. m."
  },
  {
    id: "n10",
    title: "Medicina pediátrica",
    category: "Medicinas",
    urgency: "Crítica",
    orgId: "9", // A.C Don Bosco Hoy
    received: 20,
    inTransit: 17,
    goal: 102,
    publishedAt: "1 jul. 2026, 05:07 p. m."
  },
  {
    id: "n11",
    title: "Bolsas negras grandes de basura",
    category: "Higiene",
    urgency: "Crítica",
    orgId: "9", // A.C Don Bosco Hoy
    received: 0,
    inTransit: 0,
    goal: 100,
    publishedAt: "1 jul. 2026, 05:07 p. m."
  },
  {
    id: "n12",
    title: "Ropa para adultos",
    category: "Ropa",
    urgency: "Alta",
    orgId: "2", // La Lucha - Urbanización
    received: 1,
    inTransit: 1,
    goal: 8,
    publishedAt: "1 jul. 2026, 09:57 p. m."
  },
  {
    id: "n13",
    title: "Toallas sanitarias",
    category: "Higiene",
    urgency: "Media",
    orgId: "10", // Fundación huellas (simulado como Hermanas Las Carmelitas)
    received: 0,
    inTransit: 0,
    goal: 30,
    publishedAt: "1 jul. 2026, 10:38 a. m."
  },
  {
    id: "n14",
    title: "Jabón para lavar ropa",
    category: "Higiene",
    urgency: "Media",
    orgId: "10", // Fundación huellas (simulado)
    received: 0,
    inTransit: 0,
    goal: 5,
    publishedAt: "1 jul. 2026, 10:35 a. m."
  }
];
```

---

## 📱 Módulo 1: Plataforma Pública ("Ayuda en Camino")

La barra de navegación principal (`Navbar`) debe permitir alternar entre las siguientes vistas principales:
- **`¿Dónde ayudar?`**: Directorio de organizaciones.
- **`¿Con qué ayudar?`**: Buscador y grilla de necesidades.
- **`Ayudar desde el exterior`**: Guías de soporte internacional.
- **`Acceso / Registro`**: Portal para organizaciones.

### 1. Página de Inicio (Home)
- **Emergency Alert Banner**: Barra delgada roja superior con animación de texto sutil tipo marquesina/ticker.
- **Hero Section**:
  - Título principal impactante.
  - Botón grande amarillo que enlaza a `¿Con qué ayudar?`.
  - **Mapa SVG Interactivo de Venezuela**: Dibujar o incrustar un mapa SVG simple con las divisiones de estados clave (Distrito Capital, Miranda, La Guaira, Aragua, Vargas). Al menos 3 estados deben incluir un círculo rojo pulsing (`animation: pulse 1.5s infinite;`). Al hacer clic en un estado del mapa, redirige al usuario a la página de necesidades con el filtro de estado preestablecido.
- **Estadísticas Clave**:
  - 4 contadores animados que se calculan reactivamente leyendo el estado global:
    - *Necesidades activas* (Total de necesidades cuya cantidad recibida es menor que la meta).
    - *Organizaciones* (Total de organizaciones en el mock).
    - *Insumos en camino* (Suma de la propiedad `inTransit` de todas las necesidades).
    - *Insumos entregados* (Suma de la propiedad `received` de todas las necesidades).
- **¿Cómo funciona? Section**: Infografía con 3 pasos (1. Elige una necesidad, 2. Comprométete, 3. Ve y entrega) estilizada con bordes glassmorphism e iconos minimalistas.

### 2. Buscador y Grilla de Necesidades ("¿Con qué ayudar?")
- **Barra de Filtros de Categoría**: Tags horizontales de desplazamiento lateral con iconos representativos.
- **Selectores de Filtros**:
  - Selector de Urgencia con botones ovalados interactivos: *Todas*, *Crítica* (rojo), *Alta* (naranja), *Media* (amarillo), *Baja* (verde).
  - Selector desplegable de Estados de Venezuela.
  - Input de búsqueda de texto libre (busca en tiempo real en los campos `title` y en el nombre de la organización asociada).
- **Tarjetas de Necesidades (`NeedCard`)**:
  - Estructuradas en un Grid responsivo (1 columna en móvil, 2 en tablet, 3 en desktop).
  - **Barra de Progreso Segmentada**: Representa gráficamente los tres estados de forma proporcional:
    - Segmento Verde: Porcentaje de unidades recibidas.
    - Segmento Amarillo/Naranja: Porcentaje de unidades en camino.
    - Segmento Gris: Porcentaje restante.
    - Leyenda inferior detallada: `X recibidos` (punto verde) | `Y en camino` (punto amarillo) | `Z meta` (derecha).
  - **Botón de Acción**:
    - Si es `Crítica`: Botón rojo brillante con icono de advertencia `🚨 Ayudar ahora`.
    - Si es `Alta`, `Media` o `Baja`: Botón naranja o amarillo con icono de subida `📈 Ver y ayudar`.
- **Modal de Donación**: Al hacer clic en el botón de acción, se abre un modal de cristal. El donante ingresa su Nombre, Teléfono y Cantidad de unidades con las que se compromete. Al presionar "Confirmar":
  - Suma el valor a `inTransit` en la necesidad correspondiente.
  - Guarda la transacción en una lista global de compromisos en `localStorage`.
  - Dispara una micro-animación de éxito (con confeti o check verde animado).

### 3. Directorio de Organizaciones ("¿Dónde ayudar?")
- **Buscador**: Entrada de texto y selectores (Estado y Tipo de Entidad).
- **Tarjetas de Organización**:
  - Borde sutil del color según el tipo en hover (efecto de iluminación).
  - Muestra: Tipo de Organización (Badge de color), necesidades activas, sello `🟢 Verificada`, nombre del contacto principal, teléfono de contacto y dirección detallada.
  - Botón `Ver necesidades` en la parte inferior izquierda y una flecha `>` a la derecha. Al hacer clic, redirige al explorador de necesidades filtrando la grilla de inmediato para mostrar únicamente los ítems de esa organización.

### 4. Ayuda desde el Exterior
- Título con icono de corazón amarillo.
- Caja de selección de país: **Argentina**, **España**, **Otro país**.
- Al hacer clic, se muestra una caja de cristal con la información correspondiente (e.g. transferencias bancarias internacionales, consulados receptores, navieras autorizadas y contactos directos).

### 5. Portal de Acceso (Login)
- Panel centrado y elegante con pestañas para *Iniciar Sesión* y *Registrar Organización*.
- Inputs de formulario: Correo electrónico, Contraseña (con botón para alternar visibilidad - icono de ojo), enlace para restaurar contraseña y botón de envío amarillo con texto negro.

---

## 📋 Módulo 2: Sistema de Control Interno de Refugio (Gestor de Mamá)

Este módulo simula la interfaz administrativa a la que accedería la madre del usuario usando las credenciales preconfiguradas:
- **Correo**: `mama@refugio.org`
- **Contraseña**: `refugio2026`

Al iniciar sesión con estas credenciales, la barra de navegación cambia a un **Dashboard Administrativo de Control Interno** con los siguientes módulos de gestión local:

### 1. Panel de Gestión de Necesidades (CRUD)
- Tabla responsiva y optimizada para pantallas táctiles donde ella puede:
  - Crear nuevas necesidades de insumos especificando título, cantidad meta, categoría y urgencia.
  - Editar la cantidad meta o la urgencia de una necesidad existente.
  - Eliminar necesidades resueltas.

### 2. Bitácora de Donaciones y Tránsito ("En Camino")
- Listado de los compromisos registrados por los donantes en el portal público que están destinados a su refugio.
- Cada registro muestra: Nombre del donante, teléfono, insumo prometido, cantidad y fecha.
- **Botón verde `Confirmar Recepción`**: Al ser presionado:
  1. Mueve la cantidad prometida del estado "En Camino" (`inTransit`) al estado "Recibido" (`received`).
  2. Suma automáticamente la cantidad al Inventario Físico de Stock del refugio.
  3. Si la cantidad recibida alcanza o supera la meta, la necesidad se marca automáticamente como completada.

### 3. Inventario Físico de Almacén (Stock)
- Listado agrupado por categorías que muestra la sumatoria total de insumos que han sido confirmados como físicamente recibidos en el refugio.
- Incluye un filtro rápido por categoría y un botón para ajustar stock manualmente de ser necesario.

---

## 💾 Persistencia de Datos (Local Storage)
Para simular el backend de forma persistente y transparente:
- Crea un hook personalizado `useLocalStorage` o inicializa los estados de React leyendo de `localStorage` (`needs`, `organizations`, `donations`, `inventory`).
- Si `localStorage` está vacío, carga los datos predeterminados de `mockData.js`.
- Cada acción de donación pública o confirmación administrativa debe persistirse inmediatamente.

---

## 🚀 Requerimientos de Construcción y Despliegue
- La aplicación debe ser completamente responsive y mobile-first (menú de navegación tipo barra inferior fija en dispositivos móviles y barra lateral en escritorio).
- Debe incluir soporte para ser construida con `npm run build` sin errores de linter o compilación.
- Agrega un archivo de configuración básica para permitir su despliegue inmediato en plataformas de hosting estático (como **Vercel** o **GitHub Pages**) con un archivo `vercel.json` o scripts adecuados.
