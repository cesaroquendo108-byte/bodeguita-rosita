# PROMPT DE MIGRACIÓN A VPS (POCKETBASE) Y COMPILACIÓN APK (CAPACITOR)

Actúa como un desarrollador Frontend y DevOps experto. Tu objetivo es guiar la migración del sistema **"Arocha"** fuera de Firebase para correr de manera auto-alojada en un **VPS (Virtual Private Server)** usando **PocketBase**, optimizar la interfaz para uso móvil al 100% y preparar el empaquetado para generar una aplicación nativa de Android (**APK**).

---

## 🛠️ PARTE 1: Instalación de PocketBase en el VPS (Linux Ubuntu/Debian)

Entrega al usuario los comandos necesarios para desplegar PocketBase en su servidor:

1.  **Descargar y descomprimir PocketBase**:
    ```bash
    mkdir pocketbase && cd pocketbase
    wget https://github.com/pocketbase/pocketbase/releases/download/v0.22.12/pocketbase_0.22.12_linux_amd64.zip
    sudo apt install unzip -y
    unzip pocketbase_0.22.12_linux_amd64.zip
    ```
2.  **Configurar PocketBase como Servicio del Sistema (systemd)**:
    Crear el archivo `/etc/systemd/system/pocketbase.service` con este contenido para que se inicie automáticamente:
    ```ini
    [Unit]
    Description=PocketBase Service
    After=network.target

    [Service]
    Type=simple
    User=root
    Group=root
    WorkingDirectory=/root/pocketbase
    ExecStart=/root/pocketbase/pocketbase serve --http="0.0.0.0:80"
    Restart=always

    [Install]
    WantedBy=multi-user.target
    ```
    Habilitar e iniciar el servicio:
    ```bash
    sudo systemctl daemon-reload
    sudo systemctl enable pocketbase
    sudo systemctl start pocketbase
    ```

3.  **Configuración en el Panel de Administración de PocketBase** (Acceso vía `http://IP-DEL-VPS/_/`):
    - **Colecciones**: Crear las tablas `transactions` (billetera), `inventory` (almacén), `requirements` (requerimientos), `planner` (menú semanal), `people` (censo damnificados), `activities` (actividades de recreación) y `admins` (correos autorizados).
    - **Google Sign-In**: Activar el proveedor "Google" en la pestaña de `Auth Providers` colocando el Client ID y Client Secret generados en la Google Cloud Console.

---

## 💻 PARTE 2: Refactorización del Cliente React (Cambio de Firebase a PocketBase)

1.  **Instalar el SDK de PocketBase**:
    ```bash
    npm install pocketbase
    ```
2.  **Crear el archivo de inicialización del SDK (`src/pocketbase.js`)**:
    Reemplaza `src/firebase.js` por:
    ```javascript
    import PocketBase from 'pocketbase';

    const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL || 'http://TU-IP-DEL-VPS');

    export default pb;
    ```
3.  **Refactorizar el Contexto (`src/context/ArochaContext.jsx`)**:
    - Reemplaza las importaciones de Firebase por `pb` desde `./pocketbase`.
    - Modifica las funciones de inicio y cierre de sesión:
      ```javascript
      const loginGoogle = useCallback(async () => {
        const authData = await pb.collection('users').authWithOAuth2({ provider: 'google' });
        setFbUser(authData.record);
      }, []);

      const logout = useCallback(async () => {
        pb.authStore.clear();
        setFbUser(null);
      }, []);
      ```
    - Modifica las consultas de sincronización de colecciones para que hagan fetch dinámico a la API del VPS en tiempo real en lugar de escribir en `localStorage` o Firestore.

---

## 📱 PARTE 3: Optimización UI Mobile-First Detallada (100% Usable en Teléfonos)

Debes garantizar que la interfaz se vea y funcione exactamente como una aplicación nativa premium de finanzas en pantallas móviles. Implementa las siguientes pautas CSS y maquetación React:

### 1. Sistema de Navegación Dual (Escritorio vs. Móvil)
- **Escritorio (> 768px)**: Mantener la barra lateral fija (`SidebarNav`) con los iconos y textos grandes en el color naranja de FINVE.
- **Móvil (<= 768px)**:
  - Ocultar por completo la barra lateral (`display: none`).
  - Mostrar una **barra de pestañas inferior fija** (`BottomTabBarNav`) con estilo de cristal (`backdrop-filter: blur(12px)`), fondo `#131720` translúcido, bordes superiores finos (`border-top: 1px solid #1a202c`), y altura de `64px`.
  - Los iconos de navegación de la barra inferior deben estar alineados horizontalmente, con etiquetas pequeñas debajo del icono y un área de pulsación mínima de `48px x 48px`.

### 2. Modales Adaptados a "Bottom Sheets" (Estilo Nativo)
- En pantallas móviles, los formularios de inserción (Añadir Damnificado, Nueva Transacción, Agregar Insumo) no deben abrirse como cajas flotantes centradas.
- Deben deslizarse desde la parte inferior de la pantalla (**Bottom Sheet**) cubriendo el 85% de la altura de la pantalla, con esquinas superiores redondeadas (`border-radius: 20px 20px 0 0`) y una barra de arrastre visual decorativa en la parte superior.

### 3. Área de Contacto Táctil y Formulario Limpio
- Todos los botones, casillas de verificación y enlaces de navegación deben tener un tamaño mínimo de `48px` de altura/ancho para evitar pulsaciones erróneas.
- **Inputs optimizados para móviles**:
  - Forzar que los campos de números (montos, stock, cédulas) abran el teclado numérico telefónico de inmediato:
    ```jsx
    <input type="number" inputMode="decimal" pattern="[0-9]*" />
    ```
  - Evitar el uso de selectores nativos complejos. Diseñar desplegables limpios con opciones grandes fáciles de tocar.

### 4. Tablas Responsivas e Interactivas
- Las tablas con columnas densas (Inventario, Transacciones, Censo) no deben encogerse ni desbordar la pantalla del celular.
- Envuélvelas en un contenedor con deslizamiento horizontal seguro:
  ```css
  .table-container {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  ```
- Opcionalmente en móvil, renderiza las filas de la tabla como **tarjetas individuales (cards)** compactas, mostrando la información apilada verticalmente para una lectura cómoda sin necesidad de hacer scroll horizontal.

### 5. Escala de Tipografía e Interacciones Táctiles
- Ajustar los tamaños de fuente (`font-size`) dinámicamente con variables CSS y unidades relativas (`rem`) para evitar que títulos largos de insumos se corten o solapen.
- Desactivar los efectos basados únicamente en hover (ya que los móviles no los tienen). En su lugar, utiliza transiciones para el estado activo:
  ```css
  button:active, .clickable-card:active {
    transform: scale(0.97);
    opacity: 0.85;
    transition: transform 0.1s ease;
  }
  ```

---

## 📦 PARTE 4: Configuración de Capacitor (Conversión a APK)

1.  **Instalar dependencias**:
    ```bash
    npm install @capacitor/core @capacitor/cli
    ```
2.  **Inicializar Capacitor**:
    ```bash
    npx cap init Arocha com.refugio.arocha --web-dir=dist
    ```
3.  **Instalar y añadir plataforma Android**:
    ```bash
    npm install @capacitor/android
    npx cap add android
    ```
4.  **Flujo de compilación y sincronización**:
    Cada vez que se hagan cambios en la app React y se compile para producción:
    ```bash
    npm run build
    npx cap sync
    ```
5.  **Abrir en Android Studio para compilar el APK**:
    ```bash
    npx cap open android
    ```
    *(Indica al usuario que en Android Studio debe ir a `Build` -> `Build Bundle(s) / APK(s)` -> `Build APK(s)` para obtener su archivo `.apk` instalable en el celular de su mamá).*
