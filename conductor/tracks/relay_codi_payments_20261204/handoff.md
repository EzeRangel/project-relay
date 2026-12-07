# Handoff: Relay v0.2 — CoDi payments track

Written December 5, 2026, after Phase 4; updated the same day after closing Phase 5. Read this, then `spec.md` and `plan.md` in this folder, then `CONTEXT.md` and `docs/adr/0002-cobro-no-es-pago.md`. The plan is the source of truth; follow `conductor/workflow.md` (TDD, one commit per task, a git note on each task commit, plan updated with the short SHA, a checkpoint per phase only after the user confirms the manual verification).

**Deadlines (Mexico City time):** postulate in `pey.build` by **December 10, 23:59** (Phase 8, first task — do it early), deliver by **December 12, 23:59**. Demo must stay reachable until January 31, 2027.

## Where things stand

| Phase | State |
| --- | --- |
| 0 Build and deploy baseline | Done (`a2202f7`) |
| 1 Data model and repositories | Tasks done; the manual verification task is still unchecked |
| 2 Kapso messaging | Done (`18d8436`) |
| 3 Pey client and charges service | Done (`a161c6d`) |
| 4 Gemini agent and tools | Done (`274e315`) |
| 5 Pey webhook, polling, notifications | Done (`e76bde1`) |
| 6 Public demo and jury mode | **Next.** Not started |
| 7 Legacy removal and end-to-end | Not started |
| 8 Delivery | Not started |

Branch `feat/pivot-producto`, pushed to `origin` together with `refs/notes/commits` (push notes too: `git push origin 'refs/notes/*'`). Nothing from Phase 5 is pushed or deployed yet.

### Verified against real services (December 4–5)

- **Kapso:** inbound and outbound through the Vercel webhook (`/api/whatsapp/webhook`), webhook active, secret matches.
- **Pey push:** a real $0.01 push through `ChargesService` was approved; `GET /transaction/{id}` returned `PAID` 39 s later.
- **Gemini** (`gemini-4-hydrogen`): picks the right tool, converts relative dates, asks for missing data. About 1.1–1.5k tokens per call.
- **Production WhatsApp flow:** the owner declared a commitment, answered SÍ, received the $0.01 push and paid it. Pey delivered the webhook to the capture route.
- **Payments (Phase 5):** `VERIFY_PHASE5=1` polled the two pending pushes against the real Pey API and healed `dev`: `{"checked":2,"recorded":2,"expired":0}`. Both charges are `paid`, both commitments `confirmed` with `paid_amount_cents = 15000`, two rows in `payments` (`source: "polling"`).
- **Full suite:** 273 tests pass, 6 skipped; `tsc --noEmit` and `next build` are green.

## Code map

| Path | What it is |
| --- | --- |
| `lib/pey/client.ts` | `HttpPeyClient`: push, QR, link, `getTransaction`; zod-validated; retries only 429/503 and never a POST after a network error |
| `lib/pey/fake.ts`, `lib/pey/index.ts` | `FakePeyClient` (`pay(transactionId)` simulates approval) and `createPeyClient(env)` (`REHEARSAL=1` returns one shared fake) |
| `lib/pey/signature.ts` | Standard Webhooks verification (`{id}.{timestamp}.{rawBody}`, `whsec_` secret base64-decoded); confirmed against a live delivery |
| `lib/pey/webhook.ts` | `parsePeyWebhook(body)` for `codi.pn.payment_received` and `codi.qr.payment_received`; pesos → cents, Unix seconds → `Date`, allowlisted `payload` (no CLABE, no tracking key); returns `null` for anything else |
| `app/api/pey/webhook/route.ts` | Real handler: raw-body signature check, 401/500/400, then `PaymentsService.handleWebhook`. Lazy `getService()`/`buildService()` keeps `next build` from instantiating the DB client |
| `lib/payments/service.ts` | `PaymentsService`: `handleWebhook`, `recordPayment`, `refreshPendingPayments`; the only code that turns a CoDi transfer into state |
| `lib/charges/service.ts` | `draftCharge`, `confirmDraft` (SÍ guardrail), `executeCharge` (only caller of `createPushCharge`, `SELECT … FOR UPDATE` across the Pey call), `rejectDraft`, `createPaymentLink` |
| `lib/commitments/service.ts` | declare, find open commitment by client name, pending draft, cancel, weekly summary |
| `lib/agent/` | `commands.ts` (deterministic demo commands), `tools.ts` (7 tools; replies written in code), `llm.ts` (Gemini REST), `prompt.ts`, `dates.ts` (wall time), `format.ts`, `agent.ts` (`RelayAgent`) |
| `services/WhatsAppService.ts` | Owner allowlist, dedupe by WhatsApp id, persistence; passes `messageId`, `receivedAt`, `conversationId` to the agent |
| `app/api/whatsapp/webhook/route.ts` | Thin route; builds the whole object graph in `buildService()`, now including `PaymentsService` and the `refreshPayments` hook |
| `repositories/drizzle/drizzleChargesTransaction.ts` | Charges transaction runner; needs the `neon-serverless` Pool (interactive transactions) |
| `repositories/drizzle/drizzlePaymentsTransaction.ts` | Payments transaction runner: `commitments`, `charges`, `payments`, `webhookEvents` on one `tx` |
| `scripts/verify-phase{3,4,5}.test.ts` | Opt-in manual checks (`VERIFY_PHASE3=1` sends a real $0.01 push; `VERIFY_PHASE4=1` calls real Gemini; `VERIFY_PHASE5=1` polls real Pey and writes to `DATABASE_URL`) |

## Phase 5: what was built (and what it taught)

1. **Webhook route.** `request.text()` happens before `JSON.parse`; a bad signature returns 401, a missing secret 500, malformed JSON 400, an unprocessed event `{ ignored: 'unsupported_event' }`. `parsePeyWebhook` never copies `metadata.clabe` or `metadata.trackingKey`; only `description` and `numRef` survive. The route builds its service lazily because `db` throws at import time without `DATABASE_URL`; copy that pattern in every new route.
2. **Recording a payment.** Push correlates through `transactionId` → `charges.pey_transaction_id`; QR through `codiQrId` → `charges.pey_charge_id`. Idempotency has two keys: `webhook_events.webhook_id` (same delivery) and `payments.transaction_id` (same transfer via webhook and polling). `payments.createIfAbsent` returns `{ payment, created }`; when `created` is false, nothing else moves.
3. **Two amounts.** The payment row stores what arrived (1 cent). The commitment advances by the charge's business `amount_cents` (15000). One-shot charges (`codi_pn`, `codi_link`) become `paid` on their first payment; a QR stays `pending` and each transfer counts. A charge without `commitment_id` (demo QR) never touches a commitment.
4. **Commitment transitions.** `awaiting_deposit → confirmed` once the deposit is covered; `completed → settled` once the total is. The commitment row is locked with `findByIdForUpdate` before reading and writing, so a webhook and polling cannot overwrite each other's balance. Everything commits in one `PaymentsTransaction`.
5. **Owner notification.** Sent after commit through `KapsoClient.sendText`: `✅ ${clientName} pagó ${amount}. Lugar apartado para ${when}. Folio ${folio}.` A send failure is logged as `payments.notify.failed` and never fails the payment.
6. **Polling.** `refreshPendingPayments(now?)` reads `charges.findPending()`, skips anything that is not `codi_pn` or lacks a `pey_transaction_id`, calls `GET /transaction/{id}`, records `PAID` ones with `source: 'polling'`, and marks a still-pending charge `expired` when `expires_at` passed. Returns `{ checked, recorded, expired }`. `AgentTools.paymentStatus` calls it before reading, which fixed the "sigue pendiente" reply.
7. **Fixture.** `test/fixtures/pey/codi.pn.payment_received.json` is the real delivery: `transactionId 01M927AVHW6265ESHWFR3J7RZE`, amount `0.01`, `datePaid` `1796444942` (Unix seconds), valid live signature, CLABE and tracking key redacted. Because the saved body was redacted, route tests sign a synthetic body with a test secret; do not try to reuse the captured signature against the fixture.
8. **Not verified remotely.** The deployed Vercel route still runs the old capture handler until the next push. Phase 5 was verified locally against real Pey and the real `dev` database; browser/remote webhook verification belongs to the final end-to-end check after deployment (Phase 7).

## Phases 6–8 in one paragraph each

- **6:** `GET /api/demo/qr` creates the fixed $0.01 QR once (`expiration: 0`, `findDemoQr()` already exists) and reuses it; `POST /api/demo/command` replays canonical commands through `RelayAgent` against the real backend, rate limited; `GET /api/demo/state` returns commitments, conversation, charge timeline and payments, and calls `PaymentsService.refreshPendingPayments()` behind a 10 s cache only when a charge is `pending`; `POST /api/demo/reset` behind `DEMO_RESET_TOKEN`; `/demo` page with three zones, jury console, 2 s polling, payment feed, and the honest sandbox note. Read `node_modules/next/dist/docs/` before writing routes and pages (Next.js 16, see `AGENTS.md`). Run `/demo` past the `vercel:react-best-practices` guidance if available.
- **7:** delete `app/api/webhook/route.ts` and its test (and only those); move Vercel to the Neon **`production`** branch (see below); repoint both webhooks; one rehearsal with `REHEARSAL=1` and one real end-to-end. This is where the new Pey handler finally deploys; after that, pay one $0.01 push and confirm the owner gets the confirmation.
- **8:** postulation (name, short description saying how it uses CoDi via the Pey API), testing instructions ≤ 1000 words in Spanish, declaration of prior work (Relay v0.1 before November 14 vs. the hackathon build), 3-minute video showing a real CoDi charge and the project reacting.

## Infrastructure facts and traps

- **Database.** Vercel points at Neon branch **`dev`** (`br-rough-snow-at373e14`, endpoint `ep-sparkling-glade-atns0qp3`). It now holds the healed demo data: `charges` 1–2 `paid`, `commitments` 1–2 `confirmed`, two `payments`. `dev` is also the parent `neon-testing` clones for every test file, so demo data leaks into test branches. Before delivery: migrate and seed `production` (`br-icy-band-at5oskky`, the default branch, migration state unknown) and point Vercel there. Never point the demo at an ephemeral branch.
- **`DEMO_AMOUNT_OVERRIDE_CENTS=1` must be set in Vercel.** Without it, a SÍ requests the full business amount. Pey has no sandbox and does not refund test-account payments.
- **Pey paid pushes can predate the webhook.** A `PAID` transaction stays queryable, so polling is the safety net; never assume a missing webhook means an unpaid charge.
- **`GET /transaction` returns the payer CLABE and tracking key** inside `metadata`. Polling uses only `id`, `status`, `amount`, `datePaid`; do not persist the rest.
- **Vercel CLI is not logged in and the repo is not linked**; Vercel deploys from pushes. Ask the user for logs and environment checks.
- **Pey quirks:** the `codiId` is not purely numeric (`358413821e358413821e`); Pey strips accents from the concept ("Anticipo Verificacion"); success responses carry no request id; `GET /transaction` omitted `payableId`; webhook `bankAccountId` arrives as `null`.
- **Kapso sandbox:** one recipient (the owner), no templates, sessions expire — reactivate right before recording. Senders are matched by the last ten digits (`521…` vs `52…`).
- **Wall time (ADR 0001):** `scheduled_at` stores the salon's local time in a `timestamp` column; in code a `Date` whose UTC fields hold local time. Use `toWallTime(now, business.timezone)`; do not mix with real instants. `created_at` columns are real instants from `now()`.
- **SÍ regex:** the spec's `\b` never matches `sí` in JavaScript; `isConfirmation` uses a Unicode lookahead. Keep it.
- **Replies with amounts are written by code**, never by the model. Keep that property in any new tool.
- **Tests:** integration tests run on ephemeral Neon branches (~2 min for the suite). The agent test file sets a 60 s timeout because its multi-step tests time out at 20 s under parallel load. `npm run lint` already fails on pre-existing `db: any` in repositories and legacy code (including the new transaction runners, which mirror the existing pattern); lint new files with `npx eslint <paths>`. `next build` must pass.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push or touch production without the user's say-so; anything that sends a real push needs their explicit go-ahead.

## Inputs needed from the user

1. Approval to push/deploy when Phase 7 needs it; the deployed webhook still runs the capture handler.
2. `DEMO_RESET_TOKEN` in Vercel (Phase 6) and a fresh Kapso sandbox session before any WhatsApp test.
3. Confirmation before switching Vercel from `dev` to the `production` Neon branch, and before any real $0.01 push.
