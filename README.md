# Proyecto Arocha: Sistema de Gestión Logística, Inventario y Billetera para Refugios

Este es el espacio de trabajo preparado para el desarrollo de **Arocha**, un sistema privado de control de logística, inventario físico y finanzas diseñado para que tu mamá gestione y mida los insumos (alimentos, bebidas, medicinas, etc.) de su refugio en tiempo real.

El repositorio de Git ya ha sido inicializado localmente en este directorio.

---

## 🎨 Características de Arocha (Estilo FINVE)
El diseño del sistema está adaptado a la paleta de colores de **Finve**:
- **Naranja Primario**: `#fb9e1d` (Naranja financiero vibrante)
- **Fondo Oscuro Premium**: `#090c10` (Body) / `#131720` (Tarjetas)
- **Localización**: Centrado exclusivamente en el **Municipio Sucre** y sus parroquias (*Petare, Leoncio Martínez, La Dolorita, Caucagüita, Filas de Mariche*), sin componentes de mapas.
- **Inicio de sesión**: Firebase Auth con inicio de sesión de Google.
- **Gráficos e Indicadores (Backoffice)**: Visualización en tiempo real del inventario y la billetera.
- **Módulos Principales**:
  - **Billetera (Wallet)**: Control de gastos e ingresos en USD/Bs con historial de caja chica.
  - **Requerimientos**: Planificación de compras por urgencia (Crítico, Alto, Medio, Bajo).
  - **Inventario Físico**: Existencias agrupadas por 9 categorías (alimentos, bebidas, medicinas, etc.).
  - **Planificador de Alimentos**: Calendario de menú semanal con verificación automática contra stock físico para detectar desabastecimientos de ingredientes.

---

## 📁 Estructura del Proyecto

- `referencias_sistema/`
  - `media__*.png`: Las capturas de pantalla de la interfaz original.
  - `PROMPT_INSTRUCCIONES.md`: El prompt técnico de desarrollo detallado para alimentar a la otra IA, que incluye las especificaciones de Firebase, la Billetera, el Planificador de Alimentos y la localización enfocada a Municipio Sucre.

---

## 🚀 Próximos Pasos (Instrucciones para la otra IA)

1. **Leer las Especificaciones**: Pasa el archivo `referencias_sistema/PROMPT_INSTRUCCIONES.md` y las imágenes de la misma carpeta a la IA desarrolladora.
2. **Crear e Inicializar el Proyecto**: Ejecutar el comando para crear la aplicación de React dentro de este directorio (`npm create vite@latest ./ -- --template react`).
3. **Escribir el Código**: Implementar los componentes, rutas protegidas (Firebase Auth con Google) y gráficos del Backoffice detallados en la especificación.
4. **Desplegar en Vercel**: 
   - Crear un repositorio en tu cuenta de GitHub.
   - Subir el código (`git add .`, `git commit -m "feat: init arocha system"`, `git push origin main`).
   - Importar el repositorio desde la consola de Vercel para su compilación y despliegue inmediato.
   - Configurar tu dominio personalizado en la configuración de Vercel.
