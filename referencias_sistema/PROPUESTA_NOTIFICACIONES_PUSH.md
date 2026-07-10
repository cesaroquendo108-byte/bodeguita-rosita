# Propuesta: Notificaciones Push de Arocha

**Fecha:** julio 2026 · **Estado:** ✅ FASE 1 IMPLEMENTADA (APK v1.2) — Fase 2 (FCM) pendiente de proyecto Firebase

> Fase 1 en producción: P0 #1-#5 inmediatas con la app abierta (menor con retraso ya existía; se sumaron crisis aguda, medicina agotada y emergencia de bitácora) + recordatorias programadas en el APK: tomas 10:00/16:00 (si hay medicados), frescos críticos martes/viernes 6:30 y guardias 19:00 (si hay asignadas). Ids reservados 9001-9005 en `ArochaContext.jsx`.
> Para Fase 2 falta: crear proyecto Firebase (gratis, cuenta Google), descargar `google-services.json` al proyecto Android, instalar `@capacitor/push-notifications`, colección `devices` en PB y worker en el VPS.

## Principio rector

En un refugio, una notificación es una **intervención operativa**, no marketing. Cada una debe pasar tres filtros: (1) ¿salva tiempo o salud?, (2) ¿le llega SOLO a quien puede actuar?, (3) ¿es accionable al tocarla (abre la pantalla correcta)? Exceso de notificaciones = se silencian todas y perdemos el canal.

## Catálogo propuesto (por prioridad)

### P0 — Seguridad y salud (inmediatas, no silenciables)

| # | Notificación | Disparador | Audiencia | Abre |
|---|---|---|---|---|
| 1 | 🚨 **Menor con retraso** | Pase de salida vence sin confirmación de regreso (`exitPasses` vencido) | Admins + colaboradores de guardia | Censo → pases |
| 2 | 💊 **Toma de medicina pendiente** | 10:00 am y 4:00 pm si hay medicados sin toma registrada hoy (`medsLog`) | Colaboradores de salud | Alertas médicas |
| 3 | 🧠 **Crisis aguda registrada** | Solicitud psicológica con urgencia "Crisis Aguda" | Admins | Apoyo Emocional |
| 4 | 🚱 **Medicina crítica agotada** | Stock de un ítem de Medicinas cruzado con censo llega a 0 | Admins | Inventario → medicinas |
| 5 | 📟 **Emergencia en bitácora** | Entrada de `logbook` con severidad "Emergencia" | Todos los roles operativos | Bitácora |

### P1 — Operación diaria (horario laboral, agrupables)

| # | Notificación | Disparador | Audiencia |
|---|---|---|---|
| 6 | 🍲 **Despacho de frescos hoy** | Martes y viernes 6:30 am: lista corta del ciclo de frescos críticos (plan de despachos) | Cocina/almacén |
| 7 | 📋 **Guardia asignada mañana** | 7:00 pm del día anterior, a cada persona con turno (`shifts`) | La persona asignada |
| 8 | 📦 **Stock bajo del ciclo** | Ítem cae bajo su stock objetivo de ciclo (perecibilidad) — máx. 1 resumen/día | Almacén |
| 9 | 🛒 **Requerimiento crítico >48h** | Requerimiento "Crítico" sigue Pendiente tras 48 h | Admins |
| 10 | 📬 **Queja nueva en el buzón** | Registro en `complaints` — agrupada (máx. 2/día) | Admins |

### P2 — Gestión y comunidad (resumen, 1/día máximo)

| # | Notificación | Disparador | Audiencia |
|---|---|---|---|
| 11 | 🌅 **Resumen matutino** (7:00 am) | Presentes hoy, tomas pendientes, guardias del día, despachos del día | Admins |
| 12 | 🎨 **Actividad de hoy** | Actividad programada en `activities` | Colaboradores |
| 13 | 🔴 **Cambios sin sincronizar** | Cola offline > 6 h sin conexión | El dispositivo afectado |
| 14 | 🎂 **Cumpleaños en el refugio** | Fecha de nacimiento en censo (si se captura) | Bienestar |

## Reglas anti-ruido

- **Presupuesto**: máx. 3 push/día por usuario salvo P0. P1 se agrupa ("3 novedades de almacén").
- **Horario silencioso**: 9:00 pm – 6:30 am solo deja pasar P0 #1, #3 y #5.
- **Segmentación por rol**: regular NO recibe operativas (solo actividades/comunidad si opta).
- **Deep-link obligatorio**: cada push abre el hash correspondiente (`#/bienestar`, `#/personas`...).
- **Opt-out granular** por categoría en un panel de Ajustes.

## Implementación en 2 fases

**Fase 1 — Ya posible sin infraestructura nueva (1-2 días):** usar el `triggerLocalNotification` existente (Capacitor LocalNotifications) + programación local: al abrir la app se programan las recordatorias del día (tomas 10am/4pm, guardia de mañana, despacho de frescos). Cubre #2, #6, #7, #12 para quien use el APK a diario. Limitación: no llega si la app lleva días cerrada.

**Fase 2 — Push real (FCM):**
1. `@capacitor/push-notifications` + proyecto Firebase (gratis) → token FCM por dispositivo, guardado en PocketBase (colección `devices`: userId, token, rol).
2. Worker en el VPS (Node systemd o workflow n8n, como el scraper): se suscribe al realtime de PocketBase / corre cada 5 min, evalúa los disparadores del catálogo y envía vía FCM HTTP v1 a los tokens del rol correspondiente.
3. Los umbrales se leen de la misma lógica que ya existe (`overduePasses`, `medsLog`, plan de despachos por perecibilidad) — cero duplicación de reglas.
4. Web push (PWA) opcional después con el mismo worker.

**Esfuerzo estimado Fase 2:** 2-3 días (plugin + colección devices + worker con 5 disparadores P0). Recomendación: arrancar Fase 1 ya, y Fase 2 solo con los 5 P0 — medir 2 semanas y luego abrir P1.
