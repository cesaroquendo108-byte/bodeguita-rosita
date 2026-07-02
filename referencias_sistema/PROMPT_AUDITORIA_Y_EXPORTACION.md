# PROMPT DE DESARROLLO - AUDITORÍA Y EXPORTACIÓN DE DATOS (SISTEMA AROCHA)

Actúa como un desarrollador Frontend experto en React. Tu tarea es modificar el código del proyecto local (**`c:\Users\cesar\Downloads\Proyecto refugio\`**) para añadir funciones de exportación de datos (formato **CSV / Excel**) en todas las tablas principales y crear un panel de reportes consolidado apto para auditorías gubernamentales o de ONGs.

Debes modificar el contexto (`src/context/ArochaContext.jsx`), las páginas de la aplicación y crear los componentes necesarios para implementar las siguientes funciones:

---

## 1. Función General de Exportación a CSV
- **Requerimiento**: Permitir la descarga de datos tabulares en formato CSV (compatible con Excel) sin depender de librerías pesadas en el cliente, usando la API nativa de descarga de archivos.
- **Implementación**:
  - En un archivo de utilidades o en `ArochaContext.jsx`, implementa una función `exportToCSV(data, headers, filename)`:
    - Convierte el array de objetos a un string con formato CSV codificado en UTF-8 con BOM (para que Excel reconozca caracteres especiales como la Cédula o nombres con tildes).
    - Crea un elemento `<a>` temporal, genera un objeto URL (`Blob`), asigna el atributo `download` y simula el clic para iniciar la descarga.

---

## 2. Botones de Exportación en las Tablas Principales
Añade un botón de acción destacado: `📥 Exportar CSV` en las siguientes vistas:

### A. Censo de Damnificados (`Census.jsx`)
- **Datos a exportar**: Nombre Completo, Edad, Cédula de Identidad (C.I.), Sexo, Afectación Médica, Medicación Requerida, Parroquia de Origen, Estatus de Presencia, Escolaridad.
- **Botón**: Ubicado arriba de la barra de búsqueda del listado del censo.

### B. Bitácora de Movimientos Financieros (`Wallet.jsx`)
- **Datos a exportar**: Fecha y Hora, Concepto, Categoría, Tipo (Ingreso / Egreso), Moneda (USD / Bs), Monto Original.
- **Botón**: Al lado del buscador del historial de caja.

### C. Almacén de Inventario Físico (`Inventory.jsx`)
- **Datos a exportar**: Nombre Insumo, Categoría, Stock Actual, Meta Ideal, Unidad, Costo Unitario (USD), Valor Total en Stock, Parroquia/Sector.
- **Botón**: En la cabecera de la tabla de control de existencias.

### D. Bitácora de Auditoría de Salidas e Historial de Entregas
- **Datos a exportar**:
  - *Movimientos de Almacén:* Fecha, Insumo, Tipo de Movimiento (Entrada/Salida), Cantidad, Concepto de consumo, Usuario que registró.
  - *Kits Entregados a Familias:* Fecha, Damnificado, Insumo de Donación Entregado, Cantidad, Cédula del Beneficiario.

---

## 3. Vista de Reporte Consolidado de Auditoría (`AuditReport.jsx`)
- **Requerimiento**: Generar una vista consolidada de rendición de cuentas que pueda imprimirse directamente a PDF o papel con un formato limpio e institucional (sin barras laterales ni colores pesados).
- **Implementación**:
  - Crea una vista/página llamada `AuditReport.jsx` y agrégala a las vistas disponibles en el shell.
  - **Componente de Impresión (`@media print` CSS)**:
    - Diseña una hoja de estilo de impresión limpia que elimine la barra de navegación lateral, el pie de página móvil y los botones interactivos, dejando únicamente el reporte en blanco y negro de alto contraste.
  - **Estructura del Reporte**:
    1.  **Cabecera Institucional:** Nombre del Refugio (Refugio Arocha), Ubicación (Municipio Sucre, Miranda), Fecha y hora de generación, Estado de verificación.
    2.  **Resumen Financiero (Billetera):** Capital recibido, compras realizadas detalladas, balance de caja chica.
    3.  **Auditoría de Insumos Consumidos:** Total de botellones consumidos, raciones preparadas y medicinas entregadas en el periodo.
    4.  **Resumen Humano (Censo):** Damnificados totales agrupados por género, edad y condiciones médicas especiales.
    5.  **Firmas de Responsabilidad:** Bloques de firmas en el pie de página para la Coordinadora del Refugio (Mamá) y el Auditor Externo / Inspector Gubernamental.
