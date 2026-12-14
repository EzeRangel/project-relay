# Relay · Declaración de trabajo previo

## Resumen

Relay existía antes del hackatón como **v0.1**: un prototipo de agenda de citas por WhatsApp. No cobraba, no usaba CoDi ni Pey, no tenía IA y no estaba publicado. Todo lo que se presenta en el hackatón (compromisos con anticipo, cobros CoDi con la API de Pey, registro y confirmación de pagos, agente de lenguaje, demo pública y la identidad visual) se construyó entre el 4 y el 8 de diciembre de 2026, dentro del periodo del hackatón.

El historial completo está en git y se puede verificar commit por commit.

## Antes del 14 de noviembre de 2026: Relay v0.1

Se construyó el 1 y el 2 de julio de 2026, en 33 commits. El último es `98d9147`.

| Qué existía | Detalle |
| --- | --- |
| Proyecto base | Next.js, PostgreSQL en Neon, Drizzle ORM, Vitest con ramas efímeras de Neon para pruebas de integración |
| Modelo de datos de agenda | `businesses`, `business_schedules`, `business_settings`, `services`, `customers`, `appointments`, `appointment_services`, `conversations`, `messages`, `jobs` (migraciones `0000` a `0008`) |
| Servicios de agenda | `BookingService` (validar horario del negocio y traslapes) y `ReminderService` (encolar recordatorios). Nunca se conectaron a un cron |
| Conversación | Máquina de estados determinista para que un cliente agendara por WhatsApp (servicio → día → hora → confirmación), sin IA |
| WhatsApp | Una ruta `/api/webhook` que recibía mensajes de Kapso y los pasaba a la máquina de estados |
| Convención de horas | ADR 0001: las citas se guardan en la hora local del negocio |

**Lo que v0.1 no tenía:** cobros ni pagos de ningún tipo, integración con Pey o CoDi, IA, demo pública, interfaz más allá de la plantilla de Next.js, ni despliegue en producción.

## Durante el hackatón (del 14 de noviembre al 12 de diciembre de 2026)

Son 68 commits, del 4 al 8 de diciembre. Frente a v0.1 (`98d9147`), cambian 162 archivos, con unas 19,700 líneas agregadas y 3,300 eliminadas.

Relay cambió de enfoque: dejó de ser una agenda donde el cliente reserva y pasó a ser un **asistente del negocio que asegura la cita cobrando el anticipo por CoDi**.

### Construido en el hackatón

- **Modelo de compromisos y cobros.** Tablas `commitments`, `charge_drafts`, `charges`, `payments` y `webhook_events` (migración `0009`) con sus repositorios. Separamos «cobro» (solicitud) de «pago» (transferencia liquidada) (ADR 0002).
- **Cliente de la API de Pey.** Push CoDi (`/codi/pn`), QR CoDi (`/codi/qr`), liga de pago y consulta de transacciones. Las respuestas se validan, se reintenta solo ante 429/503 y nunca se repite un POST tras un error de red.
- **Servicio de cobros.** Montos calculados en código, confirmación obligatoria con «SÍ» del negocio y bloqueo de fila contra cobros dobles.
- **Webhook de Pey.** Verificación de firma sobre el cuerpo crudo, deduplicación por entrega y por transacción, avance de la cita y aviso al negocio por WhatsApp.
- **Polling de respaldo** con `GET /transaction/{id}` y vencimiento de cobros.
- **Mensajería con Kapso** nueva: cliente, verificación de firma, lista de remitentes permitidos y deduplicación (`/api/whatsapp/webhook`).
- **Agente con Gemini** con herramientas deterministas: declarar cita, preparar y ejecutar cobro, plan B con QR o liga, cancelar, resumen semanal y estado de pago. También una capa de comandos que no depende del modelo y pruebas contra inyección de instrucciones.
- **Demo pública `/demo`.** QR fijo de $0.01, consola de solo lectura con límite de uso, panel en vivo y reinicio protegido por token. También un modo de ensayo con un Pey simulado.
- **Identidad visual y sitio.** Sistema de diseño, logo, página de inicio y la demo guiada en tres pasos.
- **Pruebas.** Más de 270 pruebas automatizadas, además de pruebas manuales con pagos CoDi reales de $0.01 por push, QR, webhook y polling.

### Qué se reutilizó de v0.1

- La base técnica: Next.js, Neon, Drizzle, la configuración de pruebas y la arquitectura de rutas → servicios → repositorios.
- Las tablas `businesses`, `conversations` y `messages` con sus repositorios, que ahora guardan la conversación del negocio con Relay.
- La convención de horas de ADR 0001.

### Qué se retiró

- La ruta `/api/webhook` y la máquina de estados de agenda dejaron de usarse; la ruta se eliminó (`18f56f7`).
- `BookingService`, `ReminderService` y las tablas de agenda siguen en el repositorio pero no participan en lo que se presenta.

## Herramientas y servicios de terceros

- **API de Pey** (CoDi push, QR, liga de pago y webhooks): el núcleo del proyecto.
- **Kapso** (WhatsApp, número sandbox), **Google Gemini** (interpretación de lenguaje), **Neon** (PostgreSQL) y **Vercel** (despliegue).
- Librerías abiertas: Next.js, Drizzle ORM, Zod, Tailwind CSS, UI SDK, Solar Icons, Vitest y las fuentes Belanosima e Inter.
- **Solar Icons** (iconos, CC BY 4.0 por 480 Design; código MIT): set de iconos de la interfaz, con atribución visible en el pie del sitio.
