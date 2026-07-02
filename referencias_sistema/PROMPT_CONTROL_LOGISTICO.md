# PROMPT DE DESARROLLO - SALVAGUARDAS LOGÍSTICAS (SISTEMA AROCHA)

Actúa como un desarrollador Frontend experto en React. Tu tarea es modificar el código del proyecto local (**`c:\Users\cesar\Downloads\Proyecto refugio\`**) para añadir salvaguardas y mecanismos de control logístico que eviten errores de registro o descuidos por parte de los colaboradores.

Debes modificar el contexto (`src/context/ArochaContext.jsx`), el mock data (`src/data/mockData.js`) y las páginas necesarias para implementar los siguientes mecanismos:

---

## 1. Bitácora de Movimientos de Almacén (Evitar Sobrescritura de Stock)
- **Requerimiento**: Los colaboradores no deben poder cambiar el stock de un insumo a un número arbitrario. En su lugar, deben registrar una "Entrada" o "Salida" con un concepto, recalculando el stock y dejando un historial de auditoría.
- **Implementación**:
  - En `ArochaContext.jsx`, añade un estado para `inventoryMovements` sincronizado con `localStorage` (o Firestore) y una función `addInventoryMovement(movement)`:
    - *Campos del movimiento:* `id`, `itemId` (insumo), `type` ('Entrada' | 'Salida'), `qty` (cantidad), `concept` (ej: "Preparación de cena Lunes", "Donación recibida de X"), `userEmail`, `date`.
  - Al agregar un movimiento:
    - Si es 'Entrada': suma `qty` al stock del insumo.
    - Si es 'Salida': resta `qty` al stock del insumo (evitando que caiga por debajo de 0).
  - En `Inventory.jsx`:
    - Deshabilita la edición directa del input "Stock" para el rol `collaborator`.
    - Añade un botón en cada fila: `🔄 Registrar Movimiento` que abra un formulario flotante con: Cantidad, Tipo (Entrada/Salida) y Concepto.
    - Al final de la página de Inventario, muestra un panel colapsable llamado **`📜 Historial de Auditoría de Almacén`** que liste cronológicamente los movimientos (quién, qué, cuánto, cuándo y por qué concepto).

---

## 2. Bloqueo de Requerimientos Duplicados
- **Requerimiento**: Prevenir que dos colaboradores compren o soliciten el mismo insumo al mismo tiempo.
- **Implementación**:
  - En `Requirements.jsx`, al abrir el formulario para registrar un requerimiento nuevo:
    - Si el usuario escribe un insumo que ya existe en la lista de requerimientos en estado "Pendiente" o "En camino", muestra una advertencia visual amarilla en tiempo real:
      - `⚠️ Ya existe una solicitud activa para "[Nombre Insumo]" creada el [Fecha] por [Usuario]. ¿Deseas modificarla en lugar de crear un duplicado?`
    - Deshabilita el botón de enviar si se trata de un duplicado exacto, obligándolos a editar el requerimiento original.

---

## 3. Bloqueo del Planificador de Alimentos (Menú Aprobado)
- **Requerimiento**: Una vez que el menú semanal está aprobado por el Administrador (Dueña), los colaboradores no pueden alterar la planificación para no descuadrar la proyección de consumo.
- **Implementación**:
  - En `ArochaContext.jsx`, añade un estado boolean `plannerLocked` (guardado en `localStorage` o Firestore).
  - Añade la función `togglePlannerLock()` accesible **únicamente** para el rol `admin`.
  - En `Planner.jsx`:
    - Muestra un botón con forma de candado (🔓 / 🔒) al lado del botón de verificar stock.
    - Si el planificador está bloqueado (`plannerLocked === true`):
      - Si el usuario es `collaborator` o `regular`, deshabilita la posibilidad de hacer clic en las celdas de comida para cambiar la receta. Muestra un mensaje en pantalla indicando: *"El plan de comida semanal ha sido bloqueado por el Administrador"*.
      - Si el usuario es `admin`, puede seguir editando sin restricciones.
