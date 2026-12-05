# Handoff: Relay v0.2 — CoDi payments track

Written December 5, 2026, after Phase 4. Read this, then `spec.md` and `plan.md` in this folder, then `CONTEXT.md` and `docs/adr/0002-cobro-no-es-pago.md`. The plan is the source of truth; follow `conductor/workflow.md` (TDD, one commit per task, a git note on each task commit, plan updated with the short SHA, a checkpoint per phase only after the user confirms the manual verification).

**Deadlines (Mexico City time):** postulate in `pey.build` by **December 10, 23:59** (Phase 8, first task — do it early), deliver by **December 12, 23:59**. Demo must stay reachable until January 31, 2027.

## Where things stand

| Phase | State |
| --- | --- |
| 0 Build and deploy baseline | Done (`a2202f7`) |
| 1 Data model and repositories | Tasks done; the manual verification task is still unchecked |
| 2 Kapso messaging | Done (`18d8436`) |
| 3 Pey client and charges service | Done (`a161c6d`) |
| 4 Gemini agent and tools | Done; checkpoint in the plan |
| 5 Pey webhook, polling, notifications | **Next.** Nothing implemented beyond the capture route |
| 6 Public demo and jury mode | Not started |
| 7 Legacy removal and end-to-end | Not started |
| 8 Delivery | Not started |

Branch `feat/pivot-producto`, pushed to `origin` together with `refs/notes/commits` (push notes too: `git push origin 'refs/notes/*'`).

### Verified against real services (December 4–5)

- **Kapso:** inbound and outbound through the Vercel webhook (`/api/whatsapp/webhook`), webhook active, secret matches.
- **Pey push:** a real $0.01 push through `ChargesService` was approved; `GET /transaction/{id}` returned `PAID` 39 s later.
- **Gemini** (`gemini-4-hydrogen`): picks the right tool, converts relative dates, asks for missing data. About 1.1–1.5k tokens per call.
- **Production WhatsApp flow:** the owner declared a commitment, answered SÍ, received the $0.01 push and paid it. Pey delivered the webhook to the capture route.
- **Known gap that Phase 5 fixes:** after paying, "¿Ya pagó Prueba?" still answers "sigue pendiente". The capture route only logs; nothing records the payment. In the `dev` database: `charges` #1 is `pending` (15000 business / 1 charged), `commitments` #1 is `awaiting_deposit`, `payments` is empty.

## Code map

| Path | What it is |
| --- | --- |
| `lib/pey/client.ts` | `HttpPeyClient`: push, QR, link, `getTransaction`; zod-validated; retries only 429/503 and never a POST after a network error |
| `lib/pey/fake.ts`, `lib/pey/index.ts` | `FakePeyClient` (`pay(transactionId)` simulates approval) and `createPeyClient(env)` (`REHEARSAL=1` returns one shared fake) |
| `lib/pey/signature.ts` | Standard Webhooks verification (`{id}.{timestamp}.{rawBody}`, `whsec_` secret base64-decoded) |
| `app/api/pey/webhook/route.ts` | **Temporary capture route**: verifies, redacts `clabe`/`trackingKey`, logs `[pey-webhook-capture]`, persists nothing. Replace in Phase 5 |
| `lib/charges/service.ts` | `draftCharge`, `confirmDraft` (SÍ guardrail), `executeCharge` (only caller of `createPushCharge`, `SELECT … FOR UPDATE` across the Pey call), `rejectDraft`, `createPaymentLink` |
| `lib/commitments/service.ts` | declare, find open commitment by client name, pending draft, cancel, weekly summary |
| `lib/agent/` | `commands.ts` (deterministic demo commands), `tools.ts` (7 tools; replies written in code), `llm.ts` (Gemini REST), `prompt.ts`, `dates.ts` (wall time), `format.ts`, `agent.ts` (`RelayAgent`) |
| `services/WhatsAppService.ts` | Owner allowlist, dedupe by WhatsApp id, persistence; passes `messageId`, `receivedAt`, `conversationId` to the agent |
| `app/api/whatsapp/webhook/route.ts` | Thin route; builds the whole object graph in `buildService()` |
| `repositories/drizzle/drizzleChargesTransaction.ts` | Transaction runner; needs the `neon-serverless` Pool (interactive transactions) |
| `scripts/verify-phase{3,4}.test.ts` | Opt-in manual checks (`VERIFY_PHASE3=1` sends a real $0.01 push; `VERIFY_PHASE4=1` calls real Gemini) |

## Phase 5: what to build

1. **Fixture first.** Ask the user for the `[pey-webhook-capture]` log line of the paid push (Vercel logs; the CLI here is not logged in). Save headers and redacted body under a fixtures folder and check its `signature.valid`. If it is `false`, fix `lib/pey/signature.ts` before anything else: the spec still lists signature verification as unconfirmed against a live delivery.
2. **`POST /api/pey/webhook`:** read `request.text()` before parsing; 401 on a bad signature; dedupe by `webhook-id` (`DrizzleWebhookEventRepository.createIfAbsent`) and store **allowlisted fields only** (never `metadata.clabe`, never `trackingKey`). Keep the route thin; put the logic in a payments service.
3. **Recording a payment** (`codi.pn.payment_received`, `codi.qr.payment_received`):
   - Correlate push by `transactionId` → `charges.pey_transaction_id`; QR by its id → `charges.pey_charge_id`. Check the fixture for which field carries what.
   - `payments.createIfAbsent` keyed by `transactionId` (webhook and polling can both deliver it). `amount` is a JSON number in pesos → `Math.round(amount * 100)`; `datePaid` is Unix **seconds**.
   - **Two amounts:** the payment row stores what actually arrived (1 cent). The commitment's `paid_amount_cents` must advance by the charge's **business** `amount_cents` (15000), not by the cent. See `CONTEXT.md` "Two amounts per charge".
   - One-shot charge (push, link) → `paid` on first payment. A reusable QR stays `pending`; its payments are the record. A charge with no commitment (demo QR) never touches a commitment.
   - Commitment: `awaiting_deposit → confirmed` when the deposit is covered; `completed → settled` when the balance is covered. Advance on payment, never on charge. Do this in one transaction.
   - Notify the owner through `KapsoClient.sendText`: "✅ Ana pagó $150. Lugar apartado para el jue 10 dic, 5:00 pm. Folio …" (format helpers in `lib/agent/format.ts` and `dates.ts`).
4. **`refreshPendingPayments()`:** `GET /transaction/{id}` for each pending push charge; mark `expired` when `expires_at` passed with no payment. Call it from the `payment_status` tool (`AgentTools.paymentStatus`) before reading. This alone fixes the "sigue pendiente" reply, and it will heal charge #1 already paid in `dev`. `/api/demo/state` (Phase 6) calls it with a 10 s cache, only when a charge is pending.
5. **Tests:** duplicate delivery, out-of-order events (polling first, then webhook), unknown transaction, bad signature, no CLABE persisted.

## Phases 6–8 in one paragraph each

- **6:** `GET /api/demo/qr` creates the fixed $0.01 QR once (`expiration: 0`, `findDemoQr()` already exists) and reuses it; `POST /api/demo/command` replays canonical commands through `RelayAgent` against the real backend, rate limited; `GET /api/demo/state`; `POST /api/demo/reset` behind `DEMO_RESET_TOKEN`; `/demo` page with three zones, jury console, 2 s polling, payment feed, and the honest sandbox note. Read `node_modules/next/dist/docs/` before writing routes and pages (Next.js 16, see `AGENTS.md`). Run `/demo` past the `vercel:react-best-practices` guidance if available.
- **7:** delete `app/api/webhook/route.ts` and its test (and only those); move Vercel to the Neon **`production`** branch (see below); repoint both webhooks; one rehearsal with `REHEARSAL=1` and one real end-to-end.
- **8:** postulation (name, short description saying how it uses CoDi via the Pey API), testing instructions ≤ 1000 words in Spanish, declaration of prior work (Relay v0.1 before November 14 vs. the hackathon build), 3-minute video showing a real CoDi charge and the project reacting.

## Infrastructure facts and traps

- **Database.** Vercel currently points at Neon branch **`dev`** (`br-rough-snow-at373e14`, endpoint `ep-sparkling-glade-atns0qp3`), inferred because production writes landed there. `dev` is also the parent `neon-testing` clones for every test file, so demo data leaks into test branches. Before delivery: migrate and seed `production` (`br-icy-band-at5oskky`, the default branch, migration state unknown) and point Vercel there. Never point the demo at an ephemeral branch.
- **`DEMO_AMOUNT_OVERRIDE_CENTS=1` must be set in Vercel.** Without it, a SÍ requests the full business amount. Pey has no sandbox and does not refund test-account payments.
- **Vercel CLI is not logged in and the repo is not linked**; Vercel deploys from pushes. Ask the user for logs and environment checks.
- **Pey quirks:** the `codiId` is not purely numeric (`358413821e358413821e`); Pey strips accents from the concept ("Anticipo Verificacion"); success responses carry no request id; `GET /transaction` omitted `payableId`; webhook `bankAccountId` arrives as `null`.
- **Kapso sandbox:** one recipient (the owner), no templates, sessions expire — reactivate right before recording. Senders are matched by the last ten digits (`521…` vs `52…`).
- **Wall time (ADR 0001):** `scheduled_at` stores the salon's local time in a `timestamp` column; in code a `Date` whose UTC fields hold local time. Use `toWallTime(now, business.timezone)`; do not mix with real instants. `created_at` columns are real instants from `now()`.
- **SÍ regex:** the spec's `\b` never matches `sí` in JavaScript; `isConfirmation` uses a Unicode lookahead. Keep it.
- **Replies with amounts are written by code**, never by the model. Keep that property in any new tool.
- **Tests:** integration tests run on ephemeral Neon branches (~2 min for the suite). The agent test file sets a 60 s timeout because its multi-step tests time out at 20 s under parallel load. `npm run lint` already fails on pre-existing `db: any` in repositories and legacy code; lint new files with `npx eslint <paths>`. `next build` must pass.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push or touch production without the user's say-so; anything that sends a real push needs their explicit go-ahead.

## Inputs needed from the user

1. The `[pey-webhook-capture]` log line of the paid push (Phase 5, step 1).
2. Confirmation that `DATABASE_URL` in Vercel starts with `ep-sparkling-glade-atns0qp3`, and later the switch to `production`.
3. `DEMO_RESET_TOKEN` in Vercel (Phase 6) and a fresh Kapso sandbox session before any WhatsApp test.
