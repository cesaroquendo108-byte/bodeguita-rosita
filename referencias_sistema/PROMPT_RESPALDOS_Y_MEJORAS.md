# PROMPT DE DESARROLLO - RESPALDOS, MULTIMEDIA Y OFFLINE (SISTEMA AROCHA)

Actúa como un desarrollador Frontend y DevOps experto. Tu tarea es modificar el código del proyecto local (**`c:\Users\cesar\Downloads\Proyecto refugio\`**) para implementar el sistema de respaldos automáticos en el VPS, subida de fotografías en el censo, lógica de sincronización offline con cola de conflictos y notificaciones locales móviles.

Debes modificar la configuración de Vite, el contexto (`src/context/ArochaContext.jsx`), la página de Censo (`src/pages/Census.jsx`) e incorporar los scripts detallados a continuación:

---

## 1. Script de Respaldo Diario en el VPS (Off-site Backup)
Entrega al usuario la guía para configurar una tarea programada (`cron`) en el VPS que comprima la base de datos SQLite y la suba a una ubicación segura.
- **Script de Bash (`/root/pocketbase/backup.sh`)**:
  ```bash
  #!/bin/bash
  BACKUP_DIR="/root/pocketbase/backups"
  DATA_DIR="/root/pocketbase/pb_data"
  TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
  mkdir -p "$BACKUP_DIR"
  
  # Comprimir la base de datos y adjuntos
  tar -czf "$BACKUP_DIR/pb_backup_$TIMESTAMP.tar.gz" -C "$DATA_DIR" .
  
  # Eliminar respaldos de más de 7 días
  find "$BACKUP_DIR" -type f -mtime +7 -name "*.tar.gz" -delete
  ```
- **Programación en Cron**:
  ```bash
  # Ejecutar cada medianoche (00:00)
  0 0 * * * /bin/bash /root/pocketbase/backup.sh
  ```

---

## 2. Captura y Subida de Fotos en el Censo (Damnificado y Cédula)
- **Requerimiento**: Permitir a tu mamá capturar desde el teléfono la foto del refugiado y de su cédula al registrar la ficha.
- **Implementación**:
  - En `Census.jsx`, añade dos campos en el formulario de nueva ficha/edición:
    - *Foto de Perfil:* `<input type="file" accept="image/*" capture="user" />` (fuerza la cámara frontal en móviles).
    - *Foto de la Cédula:* `<input type="file" accept="image/*" capture="environment" />` (fuerza la cámara trasera en móviles).
  - En `ArochaContext.jsx`, modifica `addPerson` y `updatePerson` para empaquetar los datos del formulario como `FormData` (requerido por PocketBase para subidas de archivos):
    ```javascript
    const formData = new FormData();
    formData.append('name', person.name);
    if (person.photoFile) formData.append('photo', person.photoFile);
    if (person.ciPhotoFile) formData.append('ci_photo', person.ciPhotoFile);
    // Enviar formData al SDK de PocketBase
    ```
  - En la lista y fichas de `Census.jsx`, renderiza las miniaturas de las fotos cargadas consumiendo la URL de archivos de PocketBase (`pb.files.getUrl(record, record.photo)`).

---

## 3. Lógica de Cola Offline y Sincronización Granular (Offline Queue)
- **Requerimiento**: Evitar pérdida de datos o sobreescritura de tablas al trabajar sin conexión por fallas eléctricas en el colegio.
- **Implementación**:
  - En `ArochaContext.jsx`, crea un estado para `offlineQueue` persistido en `localStorage` (`arocha_offline_queue`).
  - Modifica las funciones de actualización (ej. `updateInventoryItem`, `updatePerson`, `addTransaction`):
    - Al llamarse, verifica si hay internet (`navigator.onLine`).
    - **Si NO hay internet**: Registra la acción granular en la cola: `{ action: 'update', collection: 'inventory', id, data, timestamp: Date.now() }`. Aplica el cambio en el estado local React inmediatamente para que la interfaz responda.
    - **Si hay internet**: Sincroniza directamente con el VPS.
  - Añade un escucha al evento `online` del navegador:
    - Al volver la conexión, procesa la cola de operaciones una por una en orden FIFO y envíalas al VPS, vaciando la cola al finalizar y mostrando un mensaje: *"Sincronización de datos sin conexión completada ✓"*.

---

## 4. Notificaciones Locales Sin Conexión (Capacitor)
- **Requerimiento**: Lanzar alertas directamente al teléfono sin necesidad de internet (local-first) cuando haya retraso de menores o desabastecimiento.
- **Implementación**:
  - Instalar el plugin nativo:
    ```bash
    npm install @capacitor/local-notifications
    npx cap sync
    ```
  - En `ArochaContext.jsx`, inicializa el plugin de notificaciones locales.
  - Programa disparadores locales en segundo plano:
    - *Retraso de Menor:* Al registrar un Pase de Salida, calcula la diferencia de tiempo hasta la hora de regreso. Programa una notificación local para que se active a esa hora exacta si el estado del pase no ha cambiado a "Retornado".
    - *Gas Bajo:* Al actualizar la habitabilidad, si `gasDaysRemaining <= 3`, dispara una notificación local inmediata al celular de tu mamá: *"⚠️ Alerta de gas: Quedan menos de 3 días de gas de cocina en el refugio."*

---

## 5. Soporte PWA (Despliegue Offline)
- **Requerimiento**: Asegurar que la aplicación web pueda abrirse en el celular aunque el VPS o el internet estén caídos.
- **Implementación**:
  - Instala el plugin de PWA en Vite:
    ```bash
    npm install vite-plugin-pwa -D
    ```
  - Configura `vite.config.js` para registrar el Service Worker y cachear todos los assets (`index.html`, imágenes, CSS, JS):
    ```javascript
    import { VitePWA } from 'vite-plugin-pwa';
    export default defineConfig({
      plugins: [
        react(),
        VitePWA({
          registerType: 'autoUpdate',
          workbox: { globPatterns: ['**/*.{js,css,html,ico,png,svg}'] }
        })
      ]
    });
    ```
