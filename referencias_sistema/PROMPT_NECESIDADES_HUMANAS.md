# PROMPT DE DESARROLLO - INTEGRACIÓN DE NECESIDADES HUMANAS (SISTEMA AROCHA)

Actúa como un desarrollador Frontend experto en React. Tu tarea es modificar el código del proyecto local (**`c:\Users\cesar\Downloads\Proyecto refugio\`**) para incorporar funciones que atiendan directamente las **necesidades humanas, de dignidad y de infraestructura crítica** de un refugio temporal en un colegio venezolano.

Debes modificar el contexto (`src/context/ArochaContext.jsx`), el mock data (`src/data/mockData.js`), y las páginas de la aplicación para añadir las siguientes características de impacto humano:

---

## 1. Módulo de Servicios Críticos e Infraestructura (Habitabilidad)
- **Requerimiento**: Monitorear los servicios vitales que sostienen la vida en el refugio (gas para cocinar, cisternas de agua no potable, estado de sanitarios y energía de emergencia).
- **Implementación**:
  - En `mockData.js`, añade un estado inicial de infraestructura `mockInfrastructure`:
    ```javascript
    export const mockInfrastructure = {
      gasCylindersFull: 3,
      gasCylindersEmpty: 2,
      gasDaysRemaining: 15,
      waterTankPercent: 65,
      cisternRequested: false,
      powerGeneratorFuel: '80%', // o 'N/A'
      generatorCandlesFlashlights: 12, // linternas/velas en stock
      bathroomsOperational: 3,
      bathroomsTotal: 4,
    };
    ```
  - En `ArochaContext.jsx`, añade un estado y funciones para actualizar estas variables (`updateInfrastructure`).
  - En `Dashboard.jsx`, crea un panel llamado **`🏫 Estado de Habitabilidad del Colegio`** que muestre:
    - *Gas para cocinar:* Indicador del total de bombonas llenas y vacías, con una barra de progreso que indique los días de autonomía estimados.
    - *Agua No Potable:* Nivel del tanque del colegio (%). Botón para registrar: `💧 Solicitar Camión Cisterna` (que marque el estado como solicitado).
    - *Sanitarios:* Contador de baños operativos / total.
    - *Energía de Emergencia:* Indicador de nivel de combustible de planta eléctrica y stock de velas/linternas en caso de apagón.

---

## 2. Alerta de Nutrición Infantil y Fórmulas Lácteas
- **Requerimiento**: Identificar y asegurar la alimentación especial para lactantes y bebés.
- **Implementación**:
  - En `ArochaContext.jsx`, calcula de forma reactiva en `demographics` la cantidad de **bebés lactantes (niños de 0 a 2 años)** registrados en el censo.
  - En la pestaña de `Planner.jsx` (Planificador), si el conteo de bebés de 0 a 2 años es mayor que 0, añade una alerta prominente en la parte superior:
    - `👶 Hay X bebé(s) lactante(s) en el censo. Recuerda verificar el stock de Fórmula Infantil y compotas en el Almacén.`
  - En `mockData.js` e `Inventory.jsx`, añade a la lista preconfigurada de inventario: *Fórmula de Leche Infantil (lata)* y *Compotas / Colados de frutas*.

---

## 3. Estado de Escolarización Infantil
- **Requerimiento**: Garantizar que los niños damnificados no pierdan el acceso a la educación durante su estadía.
- **Implementación**:
  - En `mockData.js` y `Census.jsx`, añade un campo al formulario de registro de menores de 18 años: `schooling` (Estado Escolar) con las opciones: `Escolarizado (asiste a clases)`, `Desescolarizado (sin cupo o traslado)`, `Tutoría de Apoyo (recibe clases dentro del refugio)`.
  - En `Census.jsx`, en las tarjetas de estadísticas de menores, calcula el porcentaje de escolarización en tiempo real y muestra un indicador visual en el listado para alertar sobre niños desescolarizados.

---

## 4. Registro de Distribución Justa de Donaciones (Dignidad)
- **Requerimiento**: Evitar conflictos y asegurar la transparencia registrando la entrega de kits de aseo, ropa y calzado a cada damnificado.
- **Implementación**:
  - En `ArochaContext.jsx`, crea un estado para `deliveries` (Entregas de Donaciones) y una función `addDelivery(delivery)`. Cada registro debe tener: `id`, `personId` (damnificado), `itemName` (ej: "Kit Higiene Femenino", "Zapatos Talla 37", "Cobija/Sábana"), `qty`, `date`.
  - En la página `Census.jsx`, añade una columna o un botón de acción en cada fila de damnificado: `🎁 Entregar Donación`. Al hacer clic, abre un modal/formulario para registrar la entrega.
  - Crea una pequeña sección en la página `Census.jsx` o en `Inventory.jsx` llamada **`📦 Bitácora de Entregas Familiares`** que muestre el historial cronológico de qué insumos ha recibido cada persona para asegurar una distribución equitativa.
