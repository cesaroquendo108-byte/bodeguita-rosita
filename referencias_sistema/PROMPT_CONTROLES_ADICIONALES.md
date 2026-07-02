# PROMPT DE DESARROLLO - CONTROLES ADICIONALES (SISTEMA AROCHA)

Actúa como un desarrollador Frontend experto en React. Tu tarea es modificar el código del proyecto local (**`c:\Users\cesar\Downloads\Proyecto refugio\`**) para añadir módulos adicionales de coordinación comunitaria, seguridad de menores, control de activos y bitácora de novedades.

Debes modificar el contexto (`src/context/ArochaContext.jsx`), el mock data (`src/data/mockData.js`) y las páginas necesarias para implementar los siguientes cuatro módulos:

---

## 1. Planificador de Guardias Comunitarias (Shifts)
- **Requerimiento**: Permitir la asignación de turnos de Cocina, Limpieza (baños/áreas comunes) y Seguridad a los damnificados y voluntarios.
- **Implementación**:
  - En `ArochaContext.jsx`, añade el estado `shifts` (turnos) con persistencia en `localStorage` (o Firestore) y funciones para asignar y remover personas de un turno:
    - *Campos del turno:* `id`, `day` (Lunes a Domingo), `type` ('Cocina' | 'Limpieza Baños' | 'Limpieza Común' | 'Seguridad'), `peopleIds` (array de IDs de personas del censo/voluntarios), `notes`.
  - Crea una nueva página `Shifts.jsx` (Guardias) accesible desde el menú lateral:
    - Grilla semanal que muestra los 4 tipos de tareas para cada día de la semana.
    - Los administradores y colaboradores pueden hacer clic en una tarea para agregar personas del censo a ese turno.
    - Se muestra el listado de personas asignadas con un botón para desvincularlas del turno.

---

## 2. Bitácora Diaria de Novedades e Incidentes (Daily Log)
- **Requerimiento**: Un muro de comunicación rápido donde el personal registra incidentes, cortes de luz, entregas de cisternas o novedades de salud al cambiar de guardia.
- **Implementación**:
  - En `ArochaContext.jsx`, añade el estado `dailyLog` y la función `addLogEntry(entry)`:
    - *Campos:* `id`, `text` (mensaje), `severity` ('Info' | 'Alerta' | 'Emergencia'), `userEmail`, `timestamp` (fecha y hora).
  - Crea una nueva página `LogBook.jsx` (Novedades) o añádelo como una sección en el Dashboard principal:
    - Un feed ordenado de forma cronológica inversa (las novedades más recientes primero).
    - Un formulario rápido para escribir una novedad, seleccionar su nivel de severidad (Info = verde, Alerta = amarillo, Emergencia = rojo) y enviarla.
    - Muestra quién escribió la novedad y a qué hora exacta.

---

## 3. Control de Préstamos de Equipos y Activos (Asset Loans)
- **Requerimiento**: Rastrear equipos valiosos del refugio (nebulizadores, licuadoras, balones, herramientas) prestados temporalmente a damnificados para evitar que se pierdan en el colegio.
- **Implementación**:
  - En `mockData.js`, añade una lista de bienes del refugio `mockAssets`:
    - Ej: "Nebulizador 1", "Licuadora de Cocina", "Balón de Fútbol", "Caja de Herramientas".
  - En `ArochaContext.jsx`, añade el estado `assets` y las funciones `loanAsset(assetId, personId)` y `returnAsset(assetId)`.
    - Cada bien debe tener: `id`, `name`, `status` ('Disponible' | 'Prestado'), `borrowedBy` (ID de la persona del censo), `borrowedAt` (hora de salida).
  - En la pestaña de `Inventory.jsx` (o en una nueva pestaña `Assets.jsx`), añade el panel **`🔑 Control de Préstamos de Equipos`**:
    - Muestra la lista de activos. Si está disponible, permite seleccionar a un damnificado del censo de un desplegable y presionar "Prestar".
    - Si está prestado, muestra a quién, a qué hora, y añade el botón **`↩️ Registrar Devolución`** para liberarlo y regresarlo a estado "Disponible".

---

## 4. Pases de Salida de Menores (Exit Passes)
- **Requerimiento**: Controlar legal y físicamente las salidas de niños menores de 18 años del colegio, indicando quién los acompaña y a qué hora deben regresar.
- **Implementación**:
  - En `ArochaContext.jsx`, añade el estado `exitPasses` y funciones para registrar salida y entrada:
    - *Campos:* `id`, `childId` (ID del menor en el censo), `authorizedAdult` (nombre del representante que autoriza), `destination` (motivo/lugar), `outTime` (hora de salida), `expectedReturnTime` (hora estimada de regreso), `returnedAt` (hora real de regreso), `status` ('Fuera' | 'Retornado').
  - En `Census.jsx` o en una sección específica, añade un panel de **`🚸 Pases de Salida de Menores`**:
    - Formulario para registrar la salida de un niño.
    - Tabla de niños que están "Fuera" del refugio.
    - Botón para registrar el retorno: `↩️ Confirmar Regreso` (cambia el estado a 'Retornado' y guarda la hora).
    - **Alerta de Retraso**: Si la hora actual es posterior a `expectedReturnTime` y el estado sigue siendo 'Fuera', la fila del niño debe parpadear en rojo brillante y mostrar una alerta en el Dashboard: *"⚠️ Retraso Crítico: El menor [Nombre] debió regresar a las [Hora]"*.
