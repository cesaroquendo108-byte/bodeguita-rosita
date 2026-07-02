# PROMPT DE GENERACIÓN DE CÓDIGO - SISTEMA LOGÍSTICO Y HUMANITARIO "AROCHA"

Actúa como un desarrollador experto Frontend en React. Tu tarea es construir un prototipo completo de alta fidelidad, interactivo, responsive y visualmente premium para el sistema privado de control de logística, censo de damnificados e inventario llamado **"Arocha"**, diseñado específicamente para la gestión de un único centro de atención (ubicado en un colegio desocupado en el Municipio Sucre, Miranda).

---

## 🤝 Colaboración Co-Agent (Pair Programming)
- Estás trabajando en pareja con el agente de IA **Antigravity**.
- El directorio de trabajo actual donde debes escribir el código es:
  👉 **`c:\Users\cesar\Downloads\Proyecto refugio\`**
- Antigravity ya ha inicializado el repositorio Git y ha colocado las capturas de pantalla de la interfaz original en la carpeta `referencias_sistema/` para tu análisis estético.
- Tu misión en este turno es inicializar la estructura del proyecto (Vite + React) en este directorio y escribir los componentes y estilos detallados a continuación.

---

## 🎨 Identidad Visual y Paleta de Colores (FINVE Style)
El diseño debe ser de tema oscuro premium con los siguientes estilos basados en Finve:
- **Primary Color (Brand Orange)**: `#fb9e1d` (Naranja financiero vibrante).
- **Secondary Color (Orange Light)**: `#ffb229` (Color para hovers, focos de inputs y textos de resalte).
- **Dark Orange (Orange Dark)**: `#fb8c12` (Estados activos y bordes de realce).
- **Fondo Global (Dark Theme)**: `#090c10` (Negro azulado profundo).
- **Fondo de Tarjetas / Bloques**: `#131720` (Gris azulado oscuro).
- **Bordes de Tarjetas/Tablas**: `1px solid #1a202c`.
- **Efecto de Cristal (Glassmorphism)**: `backdrop-filter: blur(12px); background: rgba(19, 23, 32, 0.85);`.
- **Tipografía**: Cargar la fuente **Outfit** de Google Fonts. Todo el texto debe usar `font-family: 'Outfit', sans-serif;`.

---

## 🛠️ Arquitectura Técnica y Roles de Acceso (Firebase Auth)
- **Estructura Escalable**: Organiza el estado global usando un Contexto central de React (`ArochaContext`). Cada registro debe estar asociado a `orgId: "arocha-1"`.
- **Autenticación (Firebase Auth) con Google Sign-In**:
  - Pantalla de acceso restrictiva para iniciar sesión con Google.
  - **Permisos de Roles (Simulado/Firebase)**:
    - **Owner (Tu Mamá - `mama@refugio.org`):** Acceso y control total (crear, editar, eliminar registros de inventario, censo, planificador y transacciones financieras).
    - **Editor (Personal del Staff):** Puede registrar ingresos de inventario, añadir personas al censo o registrar donaciones, pero **no puede eliminar registros** ni editar la billetera.
    - **Guest:** Solo lectura.
- **Persistencia Local**: Vincula los estados del Contexto a `localStorage` para asegurar la persistencia inmediata al refrescar la página.

---

## 📍 Localización Geográfica Exclusiva (Municipio Sucre)
- **Sin Mapas**: Queda prohibido el uso de mapas SVG o de calor. La interfaz debe ser limpia, basada en tarjetas, paneles de control e indicadores tabulares.
- **Zonificación**: El selector de ubicación en formularios y tablas debe filtrar por las parroquias de **Municipio Sucre**: *Petare, Leoncio Martínez, La Dolorita, Caucagüita, Filas de Mariche*.

---

## 📱 Módulos de la Aplicación (Arocha Dashboard)

El sistema cuenta con una barra de navegación lateral fija (`SidebarNav`) en ordenadores y una barra inferior en teléfonos móviles, con las siguientes vistas principales:

### 1. Censo de Damnificados (Base de Datos de Usuarios)
- **CRUD Completo**: Añadir, editar y eliminar fichas de damnificados.
- **Campos**: Nombre, Edad, Cédula de Identidad (C.I.), Sexo, Afectación/Condición (ej. "Diabetes", "Discapacidad motora", "Sin afectación") y Medicación Específica.
- **Estadísticas Demográficas**: Tarjetas que calculan en tiempo real:
  - *Total Damnificados*.
  - *Desglose por edades* (Niños: 0-12, Adolescentes: 13-17, Adultos: 18-59, Adultos Mayores: 60+).
  - *Alertas Médicas Activas* (Contador de personas que requieren medicamentos específicos).

### 2. Billetera Logística y Tesorería (Wallet)
- **Finanzas**: Control del dinero disponible en USD y Bs.
- **Transacciones**: Registro de donaciones en capital recibidas y gastos en compras de insumos.
- **Cálculo de Déficit de Donación**: Compara la meta de insumos requerida frente al inventario físico, calcula el costo de compra restante y muestra cuánto capital adicional se necesita donar para cubrir la brecha.

### 3. Requerimientos Logísticos (CRUD)
- Panel privado de requerimientos de insumos urgentes.
- Permite añadir, editar y eliminar ítems indicando: Insumo, Cantidad Meta, Costo Estimado, Urgencia (Crítico, Alto, Medio, Bajo), Parroquia y Estado (Pendiente, En camino, Adquirido).

### 4. Inventario de Stock Físico (9 Categorías)
- **Categorías obligatorias**: Agua, Medicinas, Higiene, Ropa, Insumos médicos, Voluntarios, Alimentos, Comida preparada, Juguetes/Recreación.
- **Artículos críticos preconfigurados**:
  - *Agua*: Botellones de agua potable 5L.
  - *Medicinas / Insumos médicos*: Paracetamol 500mg, Nebulizadores, Colchonetas.
  - *Aseo / Limpieza general*: Bolsas de basura negras, Pañales, Cloro, Desinfectante, Jabón líquido, Crema dental, Toallas húmedas.
  - *Alimentos no perecederos*: Sardinas en lata, Atún en lata, Frutas.
- Permite registrar el Stock actual de cada insumo y el Stock ideal (Meta) para disparar alertas visuales si cae por debajo del nivel de seguridad.

### 5. Planificador de Alimentos (Calculadora de Recetas de Contingencia)
- **Calendario Semanal**: Planificación de Desayuno, Almuerzo y Cena de Lunes a Domingo.
- **Fórmulas de Recetas de Contingencia Sencillas (Preconfiguradas)**:
  1. *Arepa con atún o sardina*: Harina PAN (80g), Atún/Sardina en lata (50g), Sal (2g).
  2. *Arroz con lentejas o caraotas*: Arroz (80g), Lentejas/Caraotas secas (60g), Salsa/Aceite (5g), Sal (2g).
  3. *Pasta con salsa de tomate y atún*: Pasta (80g), Salsa de tomate/Passata (40g), Atún en lata (50g), Sal (2g).
  4. *Sopa de pollo de contingencia*: Pollo (80g), Legumbres/Verduras (150g), Sal (3g).
  5. *Bollitos de maíz con mantequilla*: Harina PAN (80g), Mantequilla (15g), Sal (2g).
- **Cálculo Automático por Censo**:
  - Al seleccionar un menú de la lista anterior, el sistema multiplica automáticamente los ingredientes de la porción por el **Número Total de Damnificados registrados en el Censo**.
- **Botón "Verificar Abastecimiento Semanal"**:
  - Analiza todas las recetas planificadas en la semana.
  - Compara la demanda total de ingredientes contra el *Inventario de Stock Físico*.
  - Muestra una alerta en rojo detallando las unidades e ingredientes faltantes que se necesitan adquirir antes de llegar al fin de semana.

### 6. Sección Infantil y Recreativa
- **Agenda de Actividades**: Programación de talleres de dibujo, juegos deportivos, cine foros y lectura.
- **Asociación de Materiales**: Registra la necesidad de materiales recreativos (hojas, colores, juguetes) que se vinculan al módulo de inventario.

---

## 📦 Mock Data Inicial (`mockData.js`)
Carga el sistema con estos datos predeterminados en `localStorage`:
- **Billetera (Saldo Inicial)**: $1,250.00 USD.
- **Censo de Damnificados Inicial**:
  1. *María Rodríguez* (42 años, C.I. 12.345.678, Femenino, Afectación: Hipertensión, Medicina: Losartán 50mg)
  2. *Carlos Espinoza* (8 años, Menor de Edad, Masculino, Afectación: Asma, Medicina: Albuterol inhalador)
  3. *Juana Pérez* (67 años, C.I. 4.567.890, Femenino, Afectación: Ninguna, Medicina: Ninguna)
- **Inventario Inicial**:
  *   *Botellones de agua potable 5L* (Stock: 10 unidades | Meta: 60 unidades | Parroquia: Petare)
  *   *Bolsas de basura negras (paquete x10)* (Stock: 5 unidades | Meta: 20 unidades | Parroquia: Petare)
  *   *Cloro concentrado 1L* (Stock: 2 unidades | Meta: 15 unidades | Parroquia: Petare)
  *   *Colchonetas individuales* (Stock: 15 unidades | Meta: 30 unidades | Parroquia: Petare)
  *   *Harina PAN 1kg* (Stock: 25 unidades | Meta: 120 unidades | Parroquia: Petare)
  *   *Atún en lata* (Stock: 30 unidades | Meta: 150 unidades | Parroquia: Petare)
