# Proyecto Arocha: Sistema de Control Logístico, Censo e Inventario para Refugios

Este es el espacio de trabajo preparado para el desarrollo de **Arocha**, un sistema privado de control de logística, inventario físico, finanzas y censo de damnificados diseñado para que tu mamá gestione y mida los insumos (alimentos, bebidas, medicinas, etc.) de su refugio en tiempo real.

El repositorio de Git ya ha sido inicializado localmente en este directorio.

---

## 🎨 Características de Arocha (Estilo FINVE)
El diseño del sistema está adaptado a la paleta de colores de **Finve**:
- **Naranja Primario**: `#fb9e1d` (Naranja financiero vibrante)
- **Fondo Oscuro Premium**: `#090c10` (Body) / `#131720` (Tarjetas)
- **Localización**: Centrado exclusivamente en el **Municipio Sucre** y sus parroquias, sin componentes de mapas.
- **Inicio de sesión**: Firebase Auth con inicio de sesión de Google y soporte de roles (Owner / Editor / Guest).
- **Módulos Principales**:
  - **Censo de Damnificados**: Base de datos de personas con registro de edad, sexo, C.I., afectaciones médicas y recetas específicas.
  - **Billetera (Wallet)**: Control de gastos e ingresos en USD/Bs con cálculo automático de déficit de donación necesario para adquirir el inventario restante.
  - **Requerimientos**: Planificación de compras por urgencia (Crítico, Alto, Medio, Bajo).
  - **Inventario Físico (9 Categorías)**: Existencias de insumos críticos como bolsas negras, cloro, pañales, colchonetas, comida no perecedera (enlatados), agua en botellones, medicinas y nebulizadores.
  - **Planificador de Alimentos con Recetas**: Calendario semanal integrado con recetas de contingencia preconfiguradas. Calcula automáticamente la demanda semanal multiplicando las porciones de receta por la población total del censo y verifica el stock disponible.
  - **Sección Infantil**: Cronograma de actividades de recreación (dibujo, lectura, juegos) y control de materiales.

---

## 📁 Estructura del Proyecto

- `referencias_sistema/`
  - `media__*.png`: Las capturas de pantalla de la interfaz original.
  - `PROMPT_INSTRUCCIONES.md`: El prompt técnico de desarrollo detallado para alimentar a la otra IA, que incluye las especificaciones del Censo, las porciones del Planificador de Alimentos, los Roles de Firebase y la metodología de trabajo colaborativo.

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
