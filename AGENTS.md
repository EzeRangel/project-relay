<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Agent skills

### Issue tracker

GitHub issues for `EzeRangel/project-relay`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles use their default label strings. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Project

Project codename: **Relay**

Relay is a WhatsApp assistant for appointment-based businesses, starting with nail salons and barbershops. The owner writes the appointment the way they would tell an assistant; Relay records a commitment, computes the deposit, sends a CoDi charge after the owner confirms with `SÍ`, and tells both the owner and the client when the bank confirms the payment.

The product is intentionally simple. It is **not** a complete scheduling platform or CRM. Every feature must directly support one of these goals:

- Reduce missed appointments.
- Save business owners time.
- Increase appointment completion rate.

## Tech Stack

- Framework: Next.js 16 (App Router)
- Runtime: Node.js
- Database: PostgreSQL (Neon serverless)
- ORM: Drizzle ORM
- Messaging: Kapso (WhatsApp sandbox)
- Payments: Pey CoDi API
- LLM: Google Gemini with function calling (REST)
- Validation: zod
- UI: Tailwind CSS v4 + Vercel UI SDK (`@ui-sdk/react`)
- Icons: Solar Icons (`@solar-icons/react`), curados en `components/ui/icons.tsx`
- Testing: Vitest + `neon-testing`

## UI & Design System

The visual system is defined in `docs/DESIGN.md` (normative tokens) and installed in:

- `app/relay-tokens.css` — CSS variables, dark theme, semantic text classes. Source of truth.
- `app/globals.css` — import order, Tailwind theme mapping, focus and motion.
- `app/fonts.ts` — Belanosima (display) + Inter (text) via `next/font`.
- `components/RelayLogo.tsx` — logo; use `onDark` over vino or noche.
- `components/ui/*` — Relay primitives: Button, Card, StatusBadge, ChatBubble, PaymentNotification, PaymentRequest.
- `components/ui/icons.tsx` — curated icon set. `outline` (2px) is the default; `line-duotone` is reserved for editorial blocks; `solid` only over a color fill.
- `components/home/*` + `content/home.ts` — homepage sections and copy. Brand voice in `docs/design-system/BRANDBOOK.md`.
- `app/design/page.tsx` — living reference at `/design`.
- `app/demo/page.tsx` + `components/demo/*` — public demo: fixed $0.01 QR, jury console, 2 s polling. It is a hackathon artifact, not a product feature. It runs as its own inactive business (`findOrCreateDemo`); never expose the owner's business, conversation or clients on it.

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

Type check:

```bash
npx tsc --noEmit
```

Lint:

```bash
npm run lint
```

`npm run lint` currently reports pre-existing `db: any` errors in `repositories/` and the legacy v0.1 code (50 errors, mostly `no-explicit-any`). Do not treat them as a regression; lint touched files with `npx eslint <paths>` and keep new code clean.

## Testing

The project uses **Vitest** for testing, with integration tests running against ephemeral PostgreSQL database branches provided by **`neon-testing`**.

### Environment Variables
Ensure the following credentials are configured in your `.env.local` file for integration tests:
```env
NEON_API_KEY="your-neon-api-key"
NEON_PROJECT_ID="your-neon-project-id"
NEON_PARENT_BRANCH_ID="br-..."  # the branch each test file clones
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
- `vitest.config.mts` caps parallel test files at 4 and uses 20 s test / 30 s hook timeouts because every database assertion pays a websocket round trip to Neon.

---

# Architecture

The backend follows a service-oriented architecture.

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

Business logic must never live inside Route Handlers.

## Agent Flow

The owner is the only allowed sender (`DEMO_OWNER_PHONE`). `WhatsAppService` deduplicates inbound messages by WhatsApp message id and stores the conversation before replying.

- A deterministic command layer handles the demo commands before the model.
- Gemini function calling selects tools: `declare_commitment`, `draft_charge`, `execute_charge`, `cancel_commitment`, `weekly_summary`, and `payment_status`.
- Amounts, phone numbers, and the `SÍ` confirmation are produced in code, never by the model. A charge executes only after an owner message matching the confirmation pattern that arrives after the draft exists.
- An appointment with no deposit stays `draft` until the owner's `SÍ`; only then is it `confirmed` and the client told. `No` cancels it. `SÍ` and `No` apply to the newest pending action only, charge or appointment.
- Replies that mention money are written in code. The model's own text is used only when it calls no tool, which is how it asks for missing data.
- Client payment confirmations are composed in code and sent after the owner's reply. A failed client send never undoes a payment or a declaration; the owner gets a separate warning.

The v0.1 finite state machine (`services/conversation/ConversationEngine.ts`), `BookingService`, `ReminderService`, and the `appointments` tables are legacy. The current WhatsApp webhook does not use them.

## Background Jobs

No cron is wired in the current flow. Reminders and cancellations are pending capabilities (`docs/PENDIENTES.md`). The `jobs` table and `DrizzleJobRepository` remain from v0.1; do not assume a job runner exists. When jobs are added, introduce a handler per job type instead of creating additional cron jobs.

## Database

v0.2 core entities:

- `commitments` — what the client owes: client, service, date, total, deposit.
- `charge_drafts` — a charge waiting for the owner's `SÍ`.
- `charges` — a request to pay (push or QR). Not a payment. The `link` method only exists in old rows: v1 has no payment links.
- `payments` — a settled CoDi transfer, keyed by Pey's `transactionId`.
- `webhook_events` — idempotency for Pey and Kapso deliveries.

Conversation and business data:

- `businesses`
- `business_schedules`
- `business_settings`
- `services`
- `customers`
- `conversations`
- `messages`
- `jobs`

v0.1 legacy tables: `appointments` and `appointment_services`.

**Commitments are the central entity of the current flow.** `appointments` is the v0.1 booking model and is not used by the WhatsApp agent.

## Design Principles

- Keep the MVP as small as possible.
- Prefer deterministic business logic.
- Money is decided by code, never by the model.
- The model never produces an amount, a phone number, or the `SÍ` confirmation.
- AI assists with language understanding, not business decisions.
- Route Handlers remain thin.
- Business logic belongs in services.
- Services communicate with repositories only.
- Never persist the payer's CLABE, tracking key, or the raw provider payload.
- Keep infrastructure inexpensive until product-market fit.
- Optimize for simplicity and maintainability over abstraction.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
