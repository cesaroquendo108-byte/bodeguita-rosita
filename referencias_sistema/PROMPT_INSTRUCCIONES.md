# PROMPT DE GENERACIÓN DE CÓDIGO - SISTEMA LOGÍSTICO Y FINANCIERO "AROCHA"

Actúa como un desarrollador experto Frontend en React. Tu tarea es construir un prototipo completo de alta fidelidad, interactivo, responsive y visualmente premium para el sistema privado de control de logística, inventario y finanzas de refugios llamado **"Arocha"**, diseñado específicamente para la gestión de un único centro de atención.

---

## 🤝 Colaboración Co-Agent (Pair Programming)
- Estás trabajando en pareja con el agente de IA **Antigravity**.
- El directorio de trabajo actual donde debes escribir el código es:
  👉 **`c:\Users\cesar\Downloads\Proyecto refugio\`**
- Antigravity ya ha inicializado el repositorio Git y ha colocado las capturas de pantalla de la interfaz original en la carpeta `referencias_sistema/` para tu análisis estético.
- Tu misión en este turno es inicializar la estructura del proyecto (Vite + React) en este directorio y escribir los componentes y estilos detallados a continuación.

---

## 🎨 Identidad Visual y Paleta de Colores (FINVE Style)
Inspirado en la paleta de colores oficial de la app Finve, el diseño debe ser de tema oscuro premium con los siguientes estilos:
- **Primary Color (Brand Orange)**: `#fb9e1d` (Naranja financiero vibrante).
- **Secondary Color (Orange Light)**: `#ffb229` (Color para hovers, focos de inputs y textos de resalte).
- **Dark Orange (Orange Dark)**: `#fb8c12` (Estados activos y bordes de realce).
- **Fondo Global (Dark Theme)**: `#090c10` (Negro azulado profundo).
- **Fondo de Tarjetas / Bloques**: `#131720` (Gris azulado oscuro).
- **Bordes de Tarjetas/Tablas**: `1px solid #1a202c`.
- **Efecto de Cristal (Glassmorphism)**: `backdrop-filter: blur(12px); background: rgba(19, 23, 32, 0.85);`.
- **Tipografía**: Cargar la fuente **Outfit** de Google Fonts. Todo el texto debe usar `font-family: 'Outfit', sans-serif;`.

---

## 🛠️ Arquitectura Técnica y Escalabilidad
- **Estructura Escalable**: Organiza el estado global usando un Contexto central de React (`ArochaContext`). Aunque actualmente el sistema maneja únicamente un refugio (**"Refugio Arocha"**), la base de datos simulada en memoria y el almacenamiento deben estar estructurados asociando los datos con un `orgId: "arocha-1"`. Esto asegurará que el sistema sea fácilmente escalable para múltiples centros en el futuro.
- **Autenticación (Firebase Auth)**: Configura la integración con **Firebase Auth** para soportar el inicio de sesión con **Google Sign-In**. Si el usuario no está autenticado, se le debe mostrar únicamente la pantalla de login.
- **Persistencia Local**: Vincula los estados del Contexto a `localStorage` de forma que los datos (billetera, inventario, requerimientos, planificador) persistan inmediatamente al refrescar la página.

---

## 📍 Localización Geográfica Exclusiva (Municipio Sucre)
- **Sin Mapas**: Queda prohibido el uso de mapas SVG o de calor. La interfaz debe ser limpia, basada en tarjetas, paneles de control e indicadores tabulares.
- **Enfoque en Municipio Sucre**: Se descarta el selector de "Estados de Venezuela". Toda la ubicación del sistema está fijada en el **Municipio Sucre**.
- **Filtro de Localidades**: El selector de ubicación en formularios y tablas debe filtrar por las siguientes **Parroquias/Sectores de Municipio Sucre**:
  - *Petare*
  - *Leoncio Martínez*
  - *La Dolorita*
  - *Caucagüita*
  - *Filas de Mariche*

---

## 📱 Módulos de la Aplicación (Arocha Dashboard)

El sistema cuenta con una barra de navegación lateral fija (`SidebarNav`) en ordenadores y una barra inferior en teléfonos móviles, con las siguientes vistas principales:

### 1. Pantalla de Acceso (Login)
- Interfaz centrada con el logo de "Arocha" en naranja financiero.
- Mensaje: *Portal de Control Interno de Refugios*.
- Botón principal de acceso: `Iniciar Sesión con Google` (con el icono oficial de Google y validación de Firebase Auth).

### 2. Tablero de Estadísticas (Dashboard)
- Datos generales de la ubicación única: **Refugio Arocha** (Municipio Sucre | Verificado).
- 4 tarjetas de estadísticas con contadores reactivos:
  - *Saldo de Billetera* (Balance neto actual de fondos).
  - *Faltantes Críticos* (Necesidades urgentes en estado Crítico).
  - *Stock en Almacén* (Total de ítems en inventario físico).
  - *Planificación Semanal* (Número de comidas programadas en el planificador).

### 3. Billetera Logística (Wallet)
Diseñada como un gestor de finanzas personales para llevar el control del dinero del refugio:
- **Resumen Financiero**: Muestra el balance disponible en USD y Bs., total de Ingresos (Donativos, subvenciones) y total de Gastos (Compras, pagos).
- **Formulario de Transacciones**: Permite registrar rápidamente un movimiento indicando Concepto, Monto, Tipo (Ingreso / Egreso), Moneda (USD / Bs) y Categoría (Alimentos, Medicinas, Transporte, Servicios, Infraestructura, Otro).
- **Historial de Movimientos**: Tabla interactiva que lista las transacciones con opción de búsqueda y eliminación.

### 4. Requerimientos Logísticos (CRUD)
- Un panel privado donde se listan los requerimientos de insumos pendientes de compra o de recibir de donantes.
- Permite añadir, editar y eliminar requerimientos con: Insumo, Cantidad Meta, Costo Estimado, Urgencia (Crítico, Alto, Medio, Bajo), Parroquia del Municipio Sucre (ej. Petare, Leoncio Martínez) y Estado (Pendiente, En camino, Adquirido).

### 5. Inventario de Stock Físico
- Tabla de control del stock real en el almacén del refugio.
- **Categorías obligatorias**: Agua, Medicinas, Higiene, Ropa, Herramientas, Insumos médicos, Voluntarios, Alimentos, Comida preparada.
- Permite registrar el Stock actual de cada insumo y el Stock ideal (Meta) para disparar alertas visuales si cae por debajo del nivel de seguridad.

### 6. Planificador de Alimentos (Meal Planner)
- **Calendario Semanal**: Una grilla interactiva de Lunes a Domingo con columnas para Desayuno, Almuerzo y Cena.
- **Formulario de Planificación**: En cada celda de comida se puede registrar el Menú planificado (ej. *"Arroz con lentejas"*) y especificar los ingredientes requeridos de inventario (ej. *"Arroz - 5 kg"*, *"Lentejas - 3 kg"*).
- **Botón "Verificar Stock"**: Analiza los ingredientes de todas las comidas planificadas en la semana y los compara con el *Inventario de Stock Físico*. Si el stock de algún ingrediente es menor que la cantidad requerida para la planificación semanal, se muestra una alerta visual detallada en color rojo indicando las unidades faltantes.

---

## 📦 Mock Data Inicial (`mockData.js`)
Carga el sistema con estos datos predeterminados en `localStorage`:
- **Billetera (Saldo Inicial)**: $1,250.00 USD.
- **Transacciones de Prueba**:
  *   *Donación Anónima*: +$500.00 USD (Categoría: Donación)
  *   *Compra de Verduras*: -$45.00 USD (Categoría: Alimentos)
  *   *Medicinas de Emergencia*: -$80.00 USD (Categoría: Medicinas)
- **Inventario Inicial**:
  *   *Agua potable 5L* (Categoría: Agua | Urgencia: Crítica | Stock: 5 botellones | Meta: 50 botellones | Parroquia: Petare)
  *   *Paracetamol 500mg* (Categoría: Medicinas | Urgencia: Crítica | Stock: 2 cajas | Meta: 20 cajas | Parroquia: Leoncio Martínez)
  *   *Arroz 1kg* (Categoría: Alimentos | Urgencia: Alta | Stock: 10 paquetes | Meta: 40 paquetes | Parroquia: La Dolorita)
- **Planificador de Alimentos (Ejemplo)**:
  *   *Lunes Almuerzo*: Menú: "Arroz con lentejas" (Ingredientes: Arroz 1kg - 5 unidades, lentejas - 3 unidades).
