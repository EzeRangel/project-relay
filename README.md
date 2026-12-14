# Relay

**Cobra el anticipo de tus citas desde WhatsApp.**

Relay es un asistente de WhatsApp para negocios con citas, empezando por salones de uñas y barberías. El negocio escribe la cita como se la diría a una asistente; Relay registra el compromiso, calcula el anticipo, manda un cobro CoDi por la API de Pey después de que el negocio responde «SÍ», y avisa al negocio y a la clienta cuando el banco confirma el pago.

**Demo pública:** [project-relay-omega.vercel.app/demo](https://project-relay-omega.vercel.app/demo)

## Qué hace

- Registra una cita con nombre, servicio, fecha, total, anticipo y celular de diez dígitos.
- Calcula el anticipo en código; el modelo nunca decide montos ni teléfonos.
- Manda un push CoDi al celular de la clienta. Si el push falla, puede ofrecer un QR o un link de pago.
- Solo cobra después de un «SÍ» del negocio que llegue después del borrador del cobro.
- Registra pagos por webhook y por polling, de forma idempotente.
- Avisa al negocio y confirma a la clienta por WhatsApp cuando el pago se liquida.
- Responde por chat el resumen semanal y el estado de un pago.

La demo pública usa un QR CoDi real de **$0.01** y una consola de solo lectura con límite de uso. Pey no tiene sandbox: cada cobro real cuesta un centavo y no se reembolsa.

## Stack

| Área | Tecnología |
| --- | --- |
| Framework | Next.js 16 (App Router) |
| Runtime | Node.js |
| Base de datos | PostgreSQL en Neon (serverless) |
| ORM | Drizzle ORM |
| Mensajería | Kapso (WhatsApp, sandbox) |
| Pagos | Pey CoDi API |
| LLM | Google Gemini con function calling (REST) |
| Validación | zod |
| UI | Tailwind CSS v4 + Vercel UI SDK (`@ui-sdk/react`) |
| Iconos | Solar Icons (`@solar-icons/react`) |
| Pruebas | Vitest + `neon-testing` |

## Arquitectura

```
Kapso webhook ──▶ Route Handler ──▶ WhatsAppService ──▶ RelayAgent (Gemini tools)
Pey webhook   ──▶ Route Handler ──▶ PaymentsService
                                            │
                                            ▼
                                   Application services
                          (Commitments, Charges, Payments)
                                            │
                                            ▼
                                      Repositories
                                            │
                                            ▼
                                       PostgreSQL
```

- Los route handlers son delgados: verifican la firma, parsean y delegan.
- La lógica de negocio vive en `services/` y `lib/`; los servicios hablan con repositorios, no con la base de datos.
- El modelo interpreta el lenguaje y elige herramientas. Los montos, los teléfonos y la confirmación `SÍ` salen de código.
- Nunca se persiste la CLABE, la clave de rastreo ni el payload crudo del pagador.

Más detalle en [`AGENTS.md`](./AGENTS.md) y [`CONTEXT.md`](./CONTEXT.md).

## Empezar

### Requisitos

- Node.js 22 o superior.
- Una base PostgreSQL; se recomienda Neon.
- Opcional para desarrollo: cuentas de Pey (CoDi), Kapso (WhatsApp) y Google Gemini.

### Instalación

```bash
npm install
cp .env.example .env.local
```

Llena al menos `DATABASE_URL`, `NEON_API_KEY`, `NEON_PROJECT_ID` y `NEON_PARENT_BRANCH_ID` en `.env.local`. El resto de variables se explican en [`.env.example`](./.env.example).

### Base de datos

```bash
npx drizzle-kit generate   # genera una migración a partir de db/schema.ts
npx drizzle-kit migrate    # aplica las migraciones pendientes
npm run db:seed            # negocio, horarios y servicios de ejemplo
```

### Desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). El sistema de diseño se ve en `/design` y la demo en `/demo`.

### Pruebas

```bash
npm run test                    # watch
npm run test:run                # una sola vez
npm run test:run path/to/file   # un archivo
```

Las pruebas de integración clonan una rama efímera de Neon por archivo. Requieren `NEON_API_KEY`, `NEON_PROJECT_ID` y `NEON_PARENT_BRANCH_ID` (el id de la rama padre) en `.env.local`; sin ellos, `test-setup.ts` falla al arrancar. La rama padre es `dev` y ya debe tener el esquema migrado.

### Tipos y lint

```bash
npx tsc --noEmit
npm run lint
```

`npm run lint` todavía reporta errores preexistentes de `no-explicit-any` en `repositories/` y en código v0.1. No son una regresión; para revisar solo lo que tocaste usa `npx eslint <paths>`.

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run start` | Sirve el build de producción |
| `npm run lint` | ESLint |
| `npm run test` | Vitest en watch |
| `npm run test:run` | Vitest una sola vez |
| `npm run db:seed` | Siembra negocio, horarios y servicios |

También existen verificaciones manuales opt-in en `scripts/verify-phase{3,4,5}.test.ts`. La de la fase 3 manda un push real de $0.01 y la de la fase 5 consulta Pey y escribe en `DATABASE_URL`; no forman parte de la suite.

## Variables de entorno

| Grupo | Variables |
| --- | --- |
| Base de datos | `DATABASE_URL`, `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_PARENT_BRANCH_ID` |
| Pey / CoDi | `PEY_API_KEY`, `PEY_WEBHOOK_SECRET`, `PEY_BANK_ACCOUNT_ID`, `CODI_EXPIRATION_SECONDS` |
| Kapso / WhatsApp | `KAPSO_API_KEY`, `KAPSO_WEBHOOK_SECRET`, `KAPSO_PHONE_NUMBER_ID` |
| Gemini | `GEMINI_API_KEY`, `GEMINI_LLM_MODEL` |
| Demo | `DEMO_OWNER_PHONE`, `DEMO_AMOUNT_OVERRIDE_CENTS`, `DEMO_RESET_TOKEN`, `REHEARSAL`, `NEXT_PUBLIC_APP_URL` |

`REHEARSAL=1` usa un cliente Pey simulado: sirve para probar el flujo completo sin mover dinero.

## Estructura

```
app/              rutas: home, /demo, /design y webhooks
components/       UI, secciones del home y piezas de la demo
lib/              agente, cobros, pagos, Pey, Kapso, notificaciones
repositories/     acceso a datos con Drizzle
services/         WhatsAppService y servicios v0.1 de agenda
db/               esquema y seed
drizzle/          migraciones
docs/             diseño, ADRs, pendientes y material de entrega
conductor/        tracks archivados y workflow de trabajo
```

## Estado

Proyecto del **Hackatón México 2026 de Pey**. La versión actual cobra anticipos por CoDi y confirma el pago a la clienta por WhatsApp. La demo pública queda disponible hasta el 31 de enero de 2027.

Los pendientes conocidos —pagos por link, plantillas de Meta, pagos parciales, recordatorios y la garantía de entrega de avisos— están en [`docs/PENDIENTES.md`](./docs/PENDIENTES.md).

## Documentación

- [`AGENTS.md`](./AGENTS.md): reglas para agentes y arquitectura actual.
- [`CONTEXT.md`](./CONTEXT.md): glosario de dominio.
- [`docs/DESIGN.md`](./docs/DESIGN.md): sistema de diseño.
- [`docs/adr/`](./docs/adr/): decisiones de arquitectura.
- [`conductor/`](./conductor/): tracks y workflow del proyecto.
