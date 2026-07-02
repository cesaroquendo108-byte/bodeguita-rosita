# PROMPT DE DESARROLLO - ERRORES OPERATIVOS FASE 2 (SISTEMA AROCHA)

Actúa como un desarrollador Frontend experto en React. Tu tarea es modificar el código del proyecto local (**`c:\Users\cesar\Downloads\Proyecto refugio\`**) para añadir validaciones avanzadas que eviten fallos humanos graves relativos a la salud de los refugiados, la seguridad infantil y el desperdicio de comida.

Debes modificar el contexto (`src/context/ArochaContext.jsx`), el censo y las páginas para implementar las siguientes salvaguardas:

---

## 1. Registro de Toma de Medicamentos (Evitar Sobredosificación)
- **Requerimiento**: Llevar un control diario estricto de las medicinas entregadas para evitar que dos colaboradores mediquen al mismo paciente en el mismo día.
- **Implementación**:
  - En `ArochaContext.jsx`, añade un estado para `medicationLog` sincronizado con `localStorage` (o Firestore) y la función `logMedicineIntake(personId, medicationName)`:
    - Cada registro debe guardar: `id`, `personId`, `medicationName`, `date` (formato YYYY-MM-DD), `time` (hora de entrega), `deliveredBy` (correo del colaborador).
  - En `Census.jsx`, en la sección de "Alertas de salud / médicas":
    - Verifica si ya existe un registro de toma para el paciente actual con la fecha de hoy.
    - Si existe, cambia el botón de registrar a un estado verde inactivo que muestre: **`✓ Entregado hoy a las [Hora] por [Nombre/Email]`**.
    - Deshabilita cualquier acción adicional de registro para ese paciente durante el resto del día actual.

---

## 2. Estatus de Asistencia Alimentaria (Cálculo Fiel de Porciones)
- **Requerimiento**: Si un damnificado no está en el refugio para comer hoy, el planificador no debe incluir su porción para evitar cocinar comida de más.
- **Implementación**:
  - En `mockData.js` y `Census.jsx`, añade a la ficha del damnificado el campo `presenceStatus` (Estatus de Presencia) con las opciones: `Presente` (come en el refugio, por defecto), `Ausente Temporal` (no come en el refugio hoy) y `Egresado` (ya no vive en el refugio).
  - En `ArochaContext.jsx`, modifica la función `verifyWeeklySupply` para que el cálculo de la demanda de ingredientes multiplicada por la población del censo **únicamente** tome en cuenta a los usuarios cuyo `presenceStatus === 'Presente'`.
  - En `Census.jsx`, en la tabla de registro, muestra una columna con el estatus y permite a los colaboradores alternar rápidamente el estatus del damnificado (Presente / Ausente Temporal) con un solo clic.

---

## 3. Control de Asistencia Recreativa Infantil (Seguridad de los Niños)
- **Requerimiento**: Controlar qué niños entran y salen de las actividades del colegio para evitar que algún menor se extravíe.
- **Implementación**:
  - En `Activities.jsx` (Recreación), al ver una actividad planificada:
    - Muestra una lista de asistencia con todos los niños (edad <= 12 años) registrados en el censo.
    - Cada niño tendrá dos estados de control táctil: **`Entrada`** y **`Salida`**.
    - Si la actividad finaliza y hay niños que marcaron "Entrada" pero no han marcado "Salida", muestra una advertencia visual prominente en color naranja brillante en la tarjeta de la actividad: *"⚠️ Alerta de Seguridad: [Nombre del Niño] no ha registrado su salida"*.
