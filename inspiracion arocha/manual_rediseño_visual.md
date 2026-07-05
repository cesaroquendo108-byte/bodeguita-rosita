# 🎨 Manual del Rediseño Visual: Fusión "Calma y Dignidad" (ACNUR + Crisis Text Line)

Este documento sirve como la guía de estilo definitiva y especificación técnica para la próxima actualización visual de **Arocha**. Fulsiona la contención y empatía emocional de **Crisis Text Line** con la seriedad estructural y el orden logístico de **ACNUR (UNHCR)**.

---

## 🖼️ Inspiración Arocha: Mockup del Nuevo Diseño y Capturas de Referencia

A continuación, se presentan el mockup de alta fidelidad que muestra el tablero móvil de Arocha rediseñado bajo esta filosofía, seguido de las capturas de pantalla de los sitios web originales tomadas directamente para referencia visual y análisis técnico de una IA de diseño:

````carousel
![Arocha Rediseñado - Mockup de Fusión](mockup_rediseño_arocha.png)
<!-- slide -->
![Captura de Referencia - Crisis Text Line](referencia_crisis_text_line.png)
<!-- slide -->
![Captura de Referencia - ACNUR / UNHCR](referencia_acnur_unhcr.png)
````

---

## 📊 1. Taxonomía de Diseño Comparada

Para entender el origen de los estilos, analizamos la anatomía visual de ambos referentes:

| Aspecto de Diseño | 🧠 Crisis Text Line (Salud Mental) | 🏛️ ACNUR / UNHCR (Protección y Datos) |
| :--- | :--- | :--- |
| **Enfoque Principal** | Aliviar la ansiedad, propiciar un canal de comunicación seguro y amigable. | Transmitir orden, control de recursos, autoridad técnica y protección oficial. |
| **Colores Dominantes** | Tonos pastel y cremas que reducen la fatiga. Texto en azul/gris profundo. | Azul institucional fuerte, blanco puro y acentos de color categóricos. |
| **Tipografía** | Redondeada, cercana, blanda (*Poppins*). | Profesional, técnica, humanista de trazos limpios (*Lato*, *Proxima Nova*). |
| **Elementos de Interfaz** | Botones redondeados gigantes, inputs amigables para pulgares, micro-animaciones. | Retícula estricta de 12 columnas, tablas de alta densidad, insignias de estado. |

---

## 🎨 2. Paleta de Colores Fusión (CSS Tokens)

La combinación cromática adopta la neutralidad acogedora de Crisis Text Line para la lectura prolongada, junto al orden técnico y la firmeza del azul de ACNUR para la gestión y las alertas.

```css
:root {
  /* --- Lienzo y Fondos --- */
  --bg-app: #f4f7f6;              /* Gris-menta muy pálido (relajante) */
  --bg-card: #ffffff;             /* Tarjetas en blanco limpio */
  --bg-sidebar: #0f172a;          /* Azul pizarra oscuro para la barra de control */

  /* --- Tipografía --- */
  --text-main: #244c5a;           /* Slate Teal de Crisis Text Line (suave, alta legibilidad) */
  --text-muted: #64748b;          /* Gris de soporte para subtítulos y metas */

  /* --- Identidad y Acciones --- */
  --accent: #0072BC;              /* Azul ACNUR (Protección y Resguardo) */
  --accent-hover: #1e3a8a;        /* Azul profundo para estados hover */
  --accent-light: #eff6ff;        /* Fondo sutil azul para realce */
  
  /* --- Estados y Semántica --- */
  --critical: #ef3346;            /* Rojo Crisis Text Line (alertas de salud y faltantes) */
  --critical-bg: #fdebec;         /* Rosa pastel para alertas no intrusivas */
  
  --warning: #ffc740;             /* Amarillo ACNUR (aviso de stock bajo o vencimiento) */
  --warning-bg: #fff9e5;          /* Fondo crema de advertencia */
  
  --ok: #32c189;                  /* Verde ACNUR (actividades y raciones cubiertas) */
  --ok-bg: #e6f7f0;               /* Verde pálido de tranquilidad */
}
```

---

## ✍️ 3. Especificación de Tipografía y Escala

Buscamos una tipografía que sea **legible en pantallas de baja calidad** bajo situaciones de campo, pero que mantenga un trazo redondeado y acogedor.

*   **Familia Propuesta:** `Public Sans` o `Lato`, sans-serif.
*   **Encabezados (`h1`, `h2`, `h3`):** Peso `700` (Bold) en color `--text-main` con un `letter-spacing: -0.02em` para verse compacto y moderno.
*   **Cuerpo de Texto:** Peso `400` (Regular) o `500` (Medium).
*   **Altura de Línea (`line-height`):**
    *   Encabezados: `1.2`
    *   Cuerpo: `1.5` (facilita la lectura a personas con cansancio extremo).
*   **Escala de Tamaños:**
    *   Título de Página: `1.6rem` (25.6px)
    *   Título de Panel: `1.1rem` (17.6px)
    *   Cuerpo de datos: `0.9rem` (14.4px)
    *   Metadatos / Etiquetas: `0.78rem` (12.48px)

---

## 🧱 4. Estructura de Componentes

### 🎴 A. Tarjetas Modulares (Cards)
*   **Bordes:** `border-radius: 12px` (esquinas suavizadas, reduciendo la agresividad visual).
*   **Sombras:** Sin contornos duros. Se utiliza una sombra difusa y transparente:
    `box-shadow: 0 4px 6px -1px rgba(36, 76, 90, 0.05), 0 2px 4px -2px rgba(36, 76, 90, 0.05);`
*   **Padding:** `16px 20px` (espaciado interno generoso para dar "respiro" a la pantalla).

### 🔘 B. Botones (Buttons)
*   **Bordes:** `border-radius: 8px`.
*   **Tipografía:** Peso `600`, tamaño `0.88rem`.
*   **Botón Primario:** Fondo `--accent`, texto blanco, transición suave.
*   **Botón Secundario (Ghost):** Fondo transparente, borde de `1px solid var(--text-main)`, texto `--text-main`.
*   **Estados Interactivos (Hovers & Active):**
    *   Al pasar el cursor (`:hover`), el botón primario cambia a `--accent-hover` con una transición de `0.2s ease-in-out` y un micro-desplazamiento vertical de `-1px` (`transform: translateY(-1px)`).
    *   Al presionarlo (`:active`), se desplaza ligeramente hacia abajo (`transform: translateY(1px)`), simulando un botón físico tridimensional, lo cual genera retroalimentación táctil de confirmación.

### 📥 C. Campos de Entrada (Inputs)
*   **Estilo:** Bordes suaves de `1px` en gris claro (`#cbd5e1`), fondo blanco o sutilmente coloreado en gris en dispositivos móviles.
*   **Focus State:** Al hacer clic, el borde cambia a `--accent` con un anillo difuso (`box-shadow: 0 0 0 3px rgba(0, 114, 188, 0.15)`) para dirigir la atención del usuario de inmediato.
*   **Bordes:** `border-radius: 8px` con altura mínima de `42px` para que sean fáciles de presionar en pantallas táctiles.

---

## ⚡ 5. Micro-interacciones y Transiciones

El rediseño debe sentirse vivo y receptivo para no frustrar al operador:
1.  **Carga de Pantallas (Fade In):** Animación de entrada de los paneles de `0.3s ease-out` con opacidad de `0` a `1` y un leve desplazamiento vertical de `10px` a `0`.
2.  **Alertas Intermitentes:** Las alertas críticas (`--critical-bg`) no deben parpadear con colores chillones. En su lugar, adoptan una transición de pulsación lenta de opacidad (`opacity: 0.9` a `1`) cada `2s` para captar la atención con gentileza.
3.  **Dropdowns y Modales:** Desplazamientos desde abajo en móviles (estilo iOS/Android nativo) con un fondo oscuro de opacidad `0.4` para centrar el enfoque.

---

## ✍️ 6. Guía de Tono y Semántica Humanitaria

ACNUR insiste en tratar a los damnificados no como estadísticas, sino como individuos con derechos y dignidad. Rediseñaremos las etiquetas del sistema de la siguiente forma:

1.  **"Censo / Damnificados"** ➔ **"🧑‍🤝‍🧑 Personas Protegidas"**
2.  **"Requerimientos de Compra"** ➔ **"📋 Necesidades Prioritarias"**
3.  **"Inventario de Stock"** ➔ **"📦 Recursos Disponibles"**
4.  **"Activos Estatales (Fiscalización)"** ➔ **"🏛️ Bienes de la Comunidad"**
5.  **"Asistencia Psicológica"** ➔ **"🧠 Apoyo Emocional Activo"**

Esta guía visual provee el marco de referencia exacto de CSS, tipografía, comportamiento y lenguaje para implementar el próximo rediseño estético de **Arocha**.
