# Sistema Arocha — Informe de Estado y Hoja de Ruta
**Refugio J.J. Arocha · Municipio Sucre, Miranda**
Preparado para presentación institucional.

---

## 1. Qué es y qué resuelve
Arocha es una plataforma integral (web + app Android) para administrar un refugio de damnificados con **control riguroso, trazabilidad de bienes del estado y coordinación en tiempo real**. Funciona con conexión intermitente (sincroniza cuando vuelve el internet) y en varios teléfonos a la vez.

## 2. Módulos operativos (ya funcionando en producción)
- **Censo de damnificados**: fichas con edad, C.I., correo, salud/medicación, presencia diaria, escolaridad de menores, fotos. Autocompletado del nombre por **cédula (CNE)**.
- **Inventario estilo supermercado**: categorías, stock/meta, costos, vencimientos, movimientos de almacén auditados (entrada/salida con responsable).
- **🏛️ Fiscalización de bienes del estado**: cada bien lleva **código de barras/QR**, ente donante y nota de entrega. Escáner con la cámara para **verificar que un bien está registrado** (evita sustitución/fraude) y **etiquetas QR imprimibles** para pegar en cada bien.
- **Escaneo de facturas con IA**: se fotografía la factura/nota de entrega y una IA (Gemini) extrae los renglones y los carga al inventario automáticamente. También por **nota de voz**.
- **Billetera y tesorería** (USD/Bs con tasa BCV en vivo), **requerimientos**, **planificador de comidas por recetas**, **habitabilidad del colegio** (agua/gas/energía/baños), **guardias**, **novedades**, **préstamos de equipos**, **pases de salida de menores**, **recreación**, **auditoría imprimible con firmas**.
- **Roles**: Administrador / Colaborador / Regular, con permisos diferenciados.
- **Asistente por Telegram (OpenClaw Arocha)**: se le manda texto, foto de factura o nota de voz y **carga los insumos sin abrir la app**.

## 3. Backoffice institucional — lo que debe tener (hoja de ruta)
Panel de administración central (inspirado en backoffices financieros), pensado para la coordinación y para reportar a los entes:

| Sección | Para qué |
|---|---|
| **Tablero ejecutivo** | KPIs en vivo: personas, ocupación, valor del inventario, bienes del estado, alertas |
| **Usuarios y roles** | Alta/baja de personal, permisos, auditoría de accesos |
| **Fiscalización / Activos del estado** | Registro por ente, notas de entrega, estado (presente/prestado/dado de baja), historial de movimientos |
| **Reportes a entes** | Generar PDF/Excel por ente donante (CORPOELEC, Concejo, etc.) con lo recibido y su uso — rendición de cuentas |
| **Auditoría** | Bitácora inmutable: quién movió qué y cuándo (entradas/salidas, entregas de kits) |
| **Analítica** | Consumo semanal, proyección de faltantes, demografía, tendencias |
| **Comunicaciones** | Plantillas de correo, envíos masivos (Resend), historial |
| **Cron / Tareas** | Respaldos, reportes automáticos, alertas programadas |
| **Base de conocimiento** | Protocolos del refugio, manuales, contactos de entes |
| **Salud y farmacia** | Control de medicamentos, tomas, vencimientos, alertas de cobertura |

## 4. Comunicaciones por correo (Resend) — qué enviar a cada rol
Cuando conectemos Resend, estas son las comunicaciones recomendadas:

**A los Administradores (coordinación/dirección):**
- Resumen diario del refugio (censo, ingresos de material, alertas críticas, caja).
- Reporte semanal de rendición de cuentas por ente (para presentar a instituciones).
- Alertas inmediatas: bien del estado no verificado, menor con retraso de regreso, gas < 3 días, medicina agotada.

**A los Colaboradores (personal operativo):**
- Su rol de guardias de la semana y recordatorios de turno.
- Lista de compras/requerimientos pendientes asignados.
- Novedades del cambio de turno (incidentes, cortes de luz, cisternas).

**A los Regulares / Refugiados (con correo registrado):**
- Bienvenida y normas de convivencia del refugio.
- Avisos generales: horarios de comida, jornadas de salud, actividades recreativas, cine foros.
- Información de trámites: escolaridad de niños, jornadas de cedulación, apoyo psicológico.
- Notificaciones personales: “su kit mensual está listo”, cita médica, recordatorio de medicación.

## 5. Arquitectura de APIs (alineada al estándar Finve)
- **Versionado y rutas limpias**: endpoints REST bajo `/api/arocha/*` (evolucionable a `/api/v1/`).
- **Autenticación por token**: header `x-api-key` para entes externos; token de sesión (PocketBase) para la app. Igual que el patrón `Authorization: Bearer` de las APIs de Finve.
- **Servicios expuestos**:
  - `GET/POST /api/arocha/inventory` — inventario (entes cargan/consultan material).
  - `GET /api/arocha/refugees` — censo con resumen demográfico (para integraciones/correos).
  - `POST /api/arocha/scan-invoice` — IA de facturas y notas de voz.
- **Backend auto-alojado** (PocketBase en VPS con HTTPS) — control y soberanía del dato.
- **Serverless en el borde** (Vercel Functions) con caché y secretos en variables de entorno (nunca en el cliente).

## 6. Listo para mañana
El sistema está **desplegado y operativo**. Al llegar los refugiados: se registran en el Censo (con cédula/foto), y todo el material que ingrese se carga por **foto de la factura, voz o el asistente de Telegram**, quedando fiscalizado con su código de barras.
