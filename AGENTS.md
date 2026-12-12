<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project

Project codename: **Relay**

Relay is a WhatsApp-first AI receptionist for appointment-based businesses. The MVP focuses on helping small businesses (starting with nail salons) reduce no-shows, automate appointment confirmations, and save time managing conversations.

The product is intentionally simple. It is **not** a complete scheduling platform or CRM. Every feature must directly support one of these goals:

- Reduce missed appointments.
- Save business owners time.
- Increase appointment completion rate.

## Tech Stack

- Framework: Next.js
- Database: PostgreSQL
- ORM: Drizzle ORM
- Messaging: Kapso (WhatsApp)
- UI: Tailwind CSS v4 + Vercel UI SDK (`@ui-sdk/react`)
- Icons: Solar Icons (`@solar-icons/react`), curados en `components/ui/icons.tsx`
- Runtime: Node.js

## UI & Design System

The visual system is defined in `docs/DESIGN.md` (normative tokens) and installed in:

- `app/relay-tokens.css` — CSS variables, dark theme, semantic text classes. Source of truth.
- `app/globals.css` — import order, Tailwind theme mapping, focus and motion.
- `app/fonts.ts` — Belanosima (display) + Inter (text) via `next/font`.
- `components/RelayLogo.tsx` — logo; use `onDark` over vino or noche.
- `components/ui/*` — Relay primitives: Button, Card, StatusBadge, ChatBubble, PaymentNotification, PaymentRequest.
- `components/ui/icons.tsx` — curated icon set. `outline` (2px) is the default; `line-duotone` is reserved for editorial blocks; `solid` only over a color fill.
- `components/home/*` + `content/home.ts` — homepage sections and copy. Structure in `docs/HOME.md`; brand voice in `docs/design-system/BRANDBOOK.md`.
- `app/design/page.tsx` — living reference at `/design`.

Rules:

- Use only design tokens (`bg-crema`, `text-noche`, `bg-surface`, `border-line`, `text-ink-muted`, `bg-vino`, `text-on-vino`, `bg-salvia`, `bg-coral`, etc.). Never raw Tailwind colors like `bg-white`, `text-gray-*`, `bg-emerald-*` or `bg-zinc-*`.
- Vino once per screen. Text over vino is `text-on-vino`. Text over arcilla, salvia or coral fills is `text-on-fill`.
- Salvia means paid only. Coral means expired, rejected or error only. Never decorative.
- Never salvia or arcilla text over crema; use the `-text` variant over `-soft`.
- Belanosima only for headings, card titles, amounts and the logo. Everything else is Inter.
- Amounts always use `text-amount` and `$150.00` format.
- No emoji, no gradients. Icons come from `components/ui/icons.tsx` (Solar Icons). `outline` is the 2px default; `line-duotone` is editorial only; `solid` only sits on a color fill.
- Build interactive primitives on `@ui-sdk/react` (unstyled, accessible, per-entry imports). Style parts with Tailwind using `data-*` state variants. Keep `@ui-sdk/core/layer.css` as the first import in `globals.css`.
- Only add shadcn/ui when UI SDK lacks a piece (for example charts or a data table). If added, apply `docs/design-system/shadcn-mapping.css` so shadcn inherits Relay tokens.
- New shared UI belongs in `components/ui`; keep route files thin and composed from primitives.

## Development

Install dependencies:

```bash
npm install
```

Run development server:

```bash
npm run dev
```

Create production build:

```bash
npm run build
```

Start production server:

```bash
npm run start
```

Lint:

```bash
npm run lint
```

## Testing

The project uses **Vitest** for testing, with integration tests running against ephemeral PostgreSQL database branches provided by **`neon-testing`**.

### Environment Variables
Ensure the following credentials are configured in your `.env.local` file for integration tests:
```env
NEON_API_KEY="your-neon-api-key"
NEON_PROJECT_ID="your-neon-project-id"
```
These allow the test setup to communicate with Neon's API to provision and destroy isolated database branches.

### Running Tests
- **Interactive Watch Mode:**
  ```bash
  npm run test
  ```
- **Single Run:**
  ```bash
  npm run test:run
  ```
- **Run Specific Test File:**
  ```bash
  npm run test:run path/to/file.test.ts
  ```

### Integration Tests Architecture
- Each test file registers the Neon testing lifecycle via `neonTesting()` in `test-setup.ts`.
- Before running the tests in a file, `neon-testing` automatically clones a temporary branch from the parent branch `dev` (which contains the migrated schema and seed data).
- The ephemeral branch's connection URI is dynamically injected into `process.env.DATABASE_URL` for the database client.
- Once all tests in the file complete, the ephemeral branch is automatically deleted.

---

# Architecture

The backend follows a service-oriented architecture.

```
Kapso Webhook
        │
        ▼
Route Handler
        │
        ▼
Conversation Router
        │
        ▼
Application Service
        │
        ▼
Repository
        │
        ▼
PostgreSQL
```

Business logic must never live inside Route Handlers.

## Conversation Flow

The MVP does **not** use AI agents or tool calling.

Instead, conversations are deterministic and implemented as a finite state machine.

Typical flow:

```
START
 ↓
SERVICE
 ↓
DATE
 ↓
TIME
 ↓
CONFIRMATION
 ↓
BOOKED
```

The current conversation state is stored in the database.

Incoming messages are routed using the current state instead of allowing an LLM to make business decisions.

## Background Jobs

A single cron job runs every minute.

Its only responsibility is processing pending jobs.

Supported job types:

- appointment.reminder
- appointment.followup

Future jobs should be added by introducing new handlers instead of creating additional cron jobs.

## Database

Core entities:

- businesses
- business_schedules
- business_settings
- services
- customers
- appointments
- appointment_services
- conversations
- messages
- jobs

Appointments are the central entity of the application.

## Design Principles

- Keep the MVP as small as possible.
- Prefer deterministic business logic.
- AI should assist with language understanding, not business decisions.
- Route Handlers remain thin.
- Business logic belongs in services.
- Services communicate with repositories only.
- Keep infrastructure inexpensive until product-market fit.
- Optimize for simplicity and maintainability over abstraction.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
