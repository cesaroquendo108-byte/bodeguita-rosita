# PROMPT DE MEJORAS Y NUEVAS FUNCIONALIDADES - SISTEMA AROCHA

Actúa como un desarrollador Frontend experto en React. Tu objetivo es actualizar y expandir el código existente en el espacio de trabajo local (**`c:\Users\cesar\Downloads\Proyecto refugio\`**) para añadir una serie de automatizaciones y herramientas logísticas de alta utilidad para el control del refugio.

Debes modificar y adaptar los archivos del contexto (`src/context/ArochaContext.jsx`), las páginas de la aplicación (`src/pages/`), y los datos iniciales (`src/data/mockData.js`) de acuerdo con los siguientes requerimientos:

---

## 1. Conexión Inteligente del Planificador de Alimentos a Requerimientos
- **Requerimiento**: Permitir a la administradora agregar a la cola de compras todos los insumos faltantes calculados por el menú semanal con un solo clic.
- **Implementación**:
  - En `ArochaContext.jsx`, añade una función `createRequirementsFromWeeklyPlanner(report)` que reciba el reporte de abastecimiento semanal. Por cada ingrediente en el reporte que no esté abastecido (`!r.ok` o `r.missingUnits > 0`), debe llamar a `addRequirement` para crear un requerimiento automático:
    - *Insumo*: Nombre del ingrediente.
    - *Cantidad*: `r.missingUnits` calculadas.
    - *Costo Estimado*: `r.missingUnits * (costo_unitario_del_inventario)`.
    - *Urgencia*: "Crítico" si la necesidad es inmediata, "Alto" en otro caso.
    - *Estado*: "Pendiente".
    - *Parroquia*: "Petare" (o la parroquia principal del refugio).
  - En la página `Planner.jsx`, cuando el reporte esté activo y muestre faltantes, añade un botón al lado de la alerta: `🛒 Generar Requerimientos Faltantes`. Al hacer clic, ejecuta la función y muestra un mensaje de confirmación ("Requerimientos agregados con éxito").

---

## 2. Enlace de Censo Médico con Inventario de Medicinas
- **Requerimiento**: Conectar la base de datos de damnificados con el stock de medicamentos para saber inmediatamente si las personas enfermas tienen cobertura médica disponible.
- **Implementación**:
  - En `ArochaContext.jsx`, añade una función de verificación cruzada que analice a los damnificados del censo con alertas médicas activas. Debe buscar el medicamento recetado en la tabla de inventario.
  - En `Census.jsx`, en la sección de "Alertas de salud / médicas", si el medicamento requerido por el paciente tiene 0 stock o no está registrado en el inventario, muestra una advertencia visual (ej: "Agotado en Almacén ⚠️") y un botón rápido: `➕ Requerir Medicamento`. Al presionarlo, debe invocar `addRequirement` para registrar la solicitud de compra de 10 unidades de ese medicamento como requerimiento crítico.

---

## 3. Calculadora Demográfica de Aseo y Artículos de Limpieza
- **Requerimiento**: Predecir el consumo de higiene general en base a la cantidad de personas en el censo.
- **Implementación**:
  - En `ArochaContext.jsx`, calcula la demanda semanal estimada de artículos de limpieza y aseo multiplicando la población del censo por tasas fijas:
    - *Bolsas de basura negras (paq. x10)*: 1 paquete por cada 15 personas a la semana.
    - *Cloro concentrado 1L* o *Desinfectante*: 1 litro por cada 8 personas a la semana.
    - *Pañales (paquete)*: 1 paquete por semana por cada niño menor o igual a 3 años en el censo.
    - *Jabón líquido 1L*: 1 litro por cada 12 personas a la semana.
  - En la página `Inventory.jsx` (o en una sección de la pestaña), añade una vista llamada `🧼 Calculadora de Consumo de Higiene`. Debe mostrar una tabla comparativa con:
    - Insumo de aseo.
    - Demanda estimada según censo actual.
    - Stock actual en inventario.
    - Estado (Abastecido / Deficitario).
    - Botón para agregar el déficit a requerimientos con un clic.

---

## 4. Alertas de Vencimiento de Alimentos y Medicinas (Expiry Dates)
- **Requerimiento**: Prevenir la pérdida de donaciones por caducidad.
- **Implementación**:
  - En `mockData.js` e `Inventory.jsx`, añade un campo de fecha opcional al modelo de inventario: `expiryDate` (Fecha de Vencimiento).
  - En `ArochaContext.jsx`, calcula el total de ítems en inventario físico cuya fecha de vencimiento esté dentro de los próximos 15 días.
  - En `Dashboard.jsx`, añade una nueva sección de alerta rápida: `⚠️ Insumos Próximos a Vencer`. Lista los insumos críticos con su fecha límite para que se utilicen de inmediato.

---

## 5. Exportador de Reportes de Situación a WhatsApp
- **Requerimiento**: Facilitar a la administradora el reporte del estado del refugio a donantes y colaboradores de FINVE.
- **Implementación**:
  - En `Dashboard.jsx`, añade un botón destacado en la cabecera: `📋 Copiar Reporte WhatsApp`.
  - Al hacer clic, debe compilar un bloque de texto de resumen estructurado y guardarlo en el portapapeles (`navigator.clipboard.writeText`) con el siguiente formato de ejemplo:
    ```text
    🏫 *REFUGIO AROCHA - REPORTE DE SITUACIÓN* 
    📍 Municipio Sucre, Miranda (Caracas)
    📅 [Fecha y Hora Actual]

    🧑‍🤝‍🧑 *CENSO DE DAMNIFICADOS:*
    - Total alojados: X personas (X niños, X alertas médicas activas).

    💰 *BILLETERA Y CAPITAL:*
    - Saldo de Caja: $X.XX USD
    - Déficit para metas: $X.XX USD (Déficit cubierto / Déficit pendiente)

    🚨 *INSUMOS CRÍTICOS EN ALERTA (STOCK BAJO):*
    - [Lista de insumos del inventario que estén en nivel crítico]

    💊 *MEDICINAS FALTANTES PARA PACIENTES:*
    - [Lista de medicamentos con stock 0 requeridos en el censo]

    🍽️ *MENÚ SEMANAL:*
    - Comidas planificadas: X / 21 comidas.
    ```
  - Muestra una notificación visual temporal en pantalla ("Reporte copiado al portapapeles, listo para pegar en WhatsApp").

---

## 6. Conexión de Roles con Firestore (Producción)
- **Requerimiento**: Sustituir el array vacío de `EDITOR_EMAILS` en `ArochaContext.jsx` por una llamada dinámica a la colección `/admins` en Firestore para leer los roles reales configurados en tu consola Firebase.
- **Implementación**:
  - Al arrancar la aplicación, si el usuario está autenticado mediante Firebase Auth, realiza una consulta a la colección `admins` buscando un documento donde el `id` o campo `email` coincida con el usuario logueado.
  - Asigna el rol correspondiente (`owner` o `editor`) dinámicamente en lugar de basarse únicamente en constantes hardcodeadas.
