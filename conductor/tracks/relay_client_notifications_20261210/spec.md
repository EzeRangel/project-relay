# Specification: Relay — Payment Confirmations to the Client

## 1. Context

Relay currently closes the payment loop only with the **owner**. When a client pays a CoDi charge, the owner receives `✅ Ana pagó $150. Lugar apartado para …`. The client receives nothing from Relay: her only confirmation is the receipt inside her bank app, and the salon still has to answer "¿ya quedé?" by hand.

This track closes the other half of the loop: the client receives a WhatsApp message when her appointment is held or settled.

It builds on the v0.2 CoDi track ([`relay_codi_payments_20261204`](../relay_codi_payments_20261204/index.md)). The deposit, balance, declaration, and notification plumbing already exists; this track adds a second recipient.

### What this is, and what it is not

These are **payment confirmations**, not general client notifications. Relay's message confirms what already happened: an anticipo was received, the balance was settled, or the place was held without a deposit. Reminders and cancellations are different capabilities and are not implied by this track; they belong to a separate one.

### Capability boundary

The hackathon runs on the **Kapso sandbox**, which has no Meta templates and only delivers free-form text to phones with an **active sandbox session** and inside the **24-hour customer-service window**. The feature is therefore a sandbox capability, not a production one: outside the window, every send fails. There is no time to approve a Meta template before delivery. The implementation stays on free-form text and treats a closed window (WhatsApp error `131047`) as an expected, non-fatal failure.

## 2. Locked decisions

| Decision | Choice |
| --- | --- |
| Channel | WhatsApp through the existing Kapso sandbox client. Free-form text only. |
| Scope | Real WhatsApp flow only. No `/demo` feature or state changes beyond one factual sentence, no new environment variables, no database migration. |
| Trigger 1 | A newly recorded payment that moves `awaiting_deposit → confirmed` or `completed → settled`. |
| Trigger 2 | An appointment declared with **no deposit**, which is `confirmed` on creation. A declaration without a valid phone is rejected, never persisted. |
| Not notified | Demo QR payments, duplicate webhook/polling deliveries, payments that do not change status, cancellations, reminders. |
| Destination | `client_phone` stays stored nationally (ten digits). `52` is composed only at the Kapso boundary. `toMxInternational` returns `52` + ten digits and normalizes legacy `521`. |
| Ordering | The owner's message goes first; the client confirmation goes second, after it. |
| Failure policy | Client notification never fails the payment or the declaration. The owner gets a **separate** short warning message. |
| Copy | Composed in code from committed data. Never written by the model. One paragraph, no emoji, no markdown, Mexican Spanish tuteo. |
| Persistence | None. The outcome is logged, not stored; the demo does not need it. |
| Demo | No visual change. Only `lib/demo/factory.ts` is wired with the same notifier so demo polling cannot swallow a real client payment. The jury console never notifies a client. |

## 3. Actors and flows

- **Owner** (Ezequiel): declares appointments and confirms charges on WhatsApp.
- **Client** (test phone): receives the CoDi request and, now, Relay's confirmation.
- **Pey**: delivers the CoDi push and reports the settlement.
- **Kapso**: delivers Relay's free-form text to both phones.

### Flow A — deposit paid

1. Owner declares `Ana Gómez, acrílicas …, anticipo $150, cel 6692727289`.
2. Owner says `SÍ`; Pey sends the CoDi push to Ana.
3. Ana approves in her bank app.
4. Pey's webhook (or polling) records the payment, advances the commitment to `confirmed` and notifies the owner.
5. Relay sends Ana: `Hola Ana Gómez: recibimos tu anticipo de $150. Tu cita de Acrílicas quedó apartada para jue 10 dic, 5:00 pm. Te esperamos.`
6. If step 5 fails, the owner receives a second message: `No pude avisarle a Ana Gómez por WhatsApp.`

### Flow B — no deposit

1. Owner declares an appointment with `depositAmountCents = 0`.
2. The commitment is created directly in `confirmed`.
3. The owner receives the reply: `Anoté: … La cita queda apartada.` (one word changes from the current "confirmada" so both sides use the same language).
4. Relay sends Ana: `Hola Ana Gómez: tu cita de Acrílicas quedó apartada para jue 10 dic, 5:00 pm. Te esperamos.`
5. If step 4 fails, the owner receives the separate warning.

### Flow C — balance settled

1. Owner says `Cóbrale el resto a Ana` and confirms with `SÍ`.
2. Ana approves the second CoDi push.
3. The commitment moves `completed → settled`.
4. The owner receives `✅ … Saldo liquidado de …`.
5. Relay sends Ana: `Hola Ana Gómez: recibimos tu pago de $300. Tu cita de Acrílicas del jue 10 dic, 5:00 pm quedó liquidada. Gracias.`

### Non-flow — public demo QR

A payment against the fixed `$0.01` demo QR has `commitmentId: null`. It updates the demo panel and **never** sends a client message.

## 4. Scope

### In scope

- `toMxInternational()` phone helper with unit tests.
- Move `toTenDigitPhone` from `lib/agent/format.ts` to `lib/phone.ts` (no behavior change) so all phone rules live in one module.
- `ClientNotifier` module: copy, destination, send, result, structured logging.
- `PaymentsService` hook for status-changing payments, with owner warning fallback.
- `AgentTools.declare` hook for zero-deposit appointments, run after the owner reply, with owner warning fallback.
- Wiring in the three real entry points that build `PaymentsService` or the agent.
- Correction of the now-false "the sandbox only reaches the owner" copy in the testing instructions and in the `/demo` live panel.
- Unit and integration tests.

### Out of scope

- Persisting notification status or adding a `client_notification` column.
- Delivery receipts or WhatsApp status webhooks.
- Retrying a failed notification automatically.
- Meta message templates or a production WhatsApp number.
- Two-way conversations with the client; inbound messages from her stay ignored by the owner allowlist.
- Reminder, cancellation, or rescheduling notices (separate track).
- Any visual or state change to `/demo`.
- Cleaning up `AGENTS.md` (its "appointments are central" framing is stale; separate docs pass).

## 5. Functional requirements

- **FR-1 — Phone format.** `toMxInternational(value)` returns `52` + ten digits for a ten-digit national number, a valid `52…` value, or a legacy `521…` value (the `1` is dropped). It returns `null` for anything else and never guesses a country code. Nothing is persisted with `52`; the country code is a channel concern.
- **FR-2 — Notifier contract.** `ClientNotifier.notify(input)` returns `{ status: 'sent', messageId }` or `{ status: 'failed', error }`. It never throws. `messageId` is `null` when Kapso accepts the request without returning one.
- **FR-3 — Payment trigger.** The payments result carries a client-notification intent only when the recorded payment was newly created **and** the commitment status actually changed to `confirmed` or `settled`. Duplicates and non-advancing payments produce no intent. The owner message is unaffected.
- **FR-4 — Declaration trigger.** `declare` registers a client confirmation only when `depositAmountCents === 0`, after the commitment is persisted. A declaration with a missing or invalid phone is never persisted; no phone-less commitment exists. The fixed reply `El celular de la clienta debe tener 10 dígitos. ¿Me lo pasas?` comes from `declare` itself, so it appears when the model calls `declare_commitment`. The deterministic command parser (`lib/agent/commands.ts`) does not match a declaration without a valid phone; that message goes to the model, which may ask in its own words, or to `HELP_REPLY` when there is no model.
- **FR-5 — Amounts.** The amount in the client message is the business amount (`charge.amountCents`), never the settled cents. In demo mode the settled amount is `$0.01` while the client message must say the real deposit or balance.
- **FR-6 — Ordering.** All database writes commit first. The owner's message is sent first; the client confirmation is sent afterwards. For payments: `notifyOwner`, then the client send, then the warning. For declarations: the agent registers the notice, `WhatsAppService` sends the reply, then runs the notice, then the warning.
- **FR-7 — Failure isolation.** A failed client send is logged as `client.notify.failed` and never rolls back, retries, or changes the payment, charge, or commitment.
- **FR-8 — Owner warning.** When the client send fails, the owner receives a **separate** message, after their confirmation. Minimal copy: `No pude avisarle a <nombre> por WhatsApp.` For an invalid destination: `No tengo un teléfono válido de <nombre>, no pude avisarle.` It does not repeat the payment or the amount. When the client send succeeds, the owner copy is unchanged.
- **FR-9 — Wiring.** The Pey webhook route, the WhatsApp webhook route, and the demo factory all use the notifier. The jury console does **not**: its read-only agent never sends to a real client.
- **FR-10 — Timeout.** The notifier's Kapso client uses `timeoutMs: 5_000` so a hung request cannot hold the request open longer than five seconds. The owner message is already out by then.
- **FR-11 — Privacy.** Logs identify a destination only by `phoneTag`. On failure, log only the error `status`/code (for example `131047`); never the raw Kapso error body, which may contain the phone number, and never the message body.
- **FR-12 — No new configuration.** The destination travels inside the commitment. There is no `DEMO_CLIENT_PHONE`, no Vercel variable, and no migration.
- **FR-13 — Partial payments are not modeled.** A recorded payment is assumed to cover its charge in full; the commitment advances by the charge's business amount. This is documented, not changed. If Pey ever reports partial payments (links), the model must change before a confirmation may state an amount.

## 6. Message copy

All variants are one paragraph, no emoji, no markdown, in Mexican Spanish tuteo. This is an explicit, temporary exception to `conductor/product-guidelines.md` (emoji, bold dates, 1–2 sentences); the exception is recorded here and deferred, not forgotten.

`formatWhen` produces `jue 10 dic, 5:00 pm`; `formatPesos` produces `$150` or `$0.01`.

| Kind | Copy |
| --- | --- |
| `appointment` | `Hola Ana Gómez: tu cita de Acrílicas quedó apartada para jue 10 dic, 5:00 pm. Te esperamos.` |
| `deposit` | `Hola Ana Gómez: recibimos tu anticipo de $150. Tu cita de Acrílicas quedó apartada para jue 10 dic, 5:00 pm. Te esperamos.` |
| `balance` | `Hola Ana Gómez: recibimos tu pago de $300. Tu cita de Acrílicas del jue 10 dic, 5:00 pm quedó liquidada. Gracias.` |

`clientName` and `service` come from the commitment exactly as stored. The notifier never shortens the name to a first name. The client reads **"apartada"**; `confirmed` is only the persisted status.

The owner's zero-deposit reply changes from `La cita queda confirmada.` to `La cita queda apartada.` so both sides of the conversation use the same word. The payment copy already says `Lugar apartado`.

## 7. Destination rules

Commitments store `client_phone` as ten digits because both declaration paths normalize it with `toTenDigitPhone`.

| Input | Output | Why |
| --- | --- | --- |
| `6692727289` | `526692727289` | Normal stored form; add the country code. |
| `526692727289` | `526692727289` | Already international; keep it. |
| `5216692727289` | `526692727289` | Legacy Mexican mobile form; normalize to the form Kapso expects. |
| `669272728` | `null` | Too short; do not guess. |
| `+1 669 272 7289` | `null` | Not a Mexican mobile; do not guess. |

When `toMxInternational` returns `null`, the notifier returns `{ status: 'failed', error: 'invalid_phone' }` without calling Kapso, and the owner sees the invalid-destination warning.

The document does not persist `52`: `commitments.client_phone` remains the national ten-digit form, which is also what the CoDi push sends to Pey (`lib/charges/service.ts`). The country code is added only when talking to Kapso.

## 8. Idempotency and ordering

The two existing keys keep the payment notification **at-most-once** per transition. They prevent duplicate notifications; they do not guarantee delivery:

1. `webhook_events.webhook_id` rejects the same Pey delivery.
2. `payments.transaction_id` rejects the same transfer arriving twice (webhook plus polling).

On top of that, the notifier only runs when `payments.createIfAbsent` returns `created: true` **and** `statusAfterPayment` changed the status. A second payment against a still-`awaiting_deposit` commitment does not re-notify; duplicate deliveries and a charge already `paid` do not notify at all. A new payment on an already-`confirmed` commitment may still produce the owner's existing message, but produces **no** client message.

`settled` is only reached from `completed`, and drafting the balance charge is what moves `confirmed → completed`. The normal balance flow therefore does reach `settled` and the "liquidada" message. The edge is a deposit equal to the total: the payment moves the commitment to `confirmed` with nothing owed, it never becomes `settled`, and the client reads "apartada", not "liquidada". This predates the track and is recorded in `docs/PENDIENTES.md`.

The declaration trigger has no payment key. Its protection is the inbound WhatsApp dedupe by `whatsappMessageId` (`services/WhatsAppService.ts`), which makes a Kapso retry a no-op. The remaining borde is the model invoking `declare` twice in one turn; a test covers it and the risk is documented, not solved with storage.

All database writes commit first. The owner and client sends happen afterwards, outside the transaction, in that order.

**Delivery guarantee: at-most-once.** Nothing records that a send is still owed. If the process dies, or Kapso fails, between the commit and the send, the notification is lost for good:

- **Payment:** `lib/payments/service.ts` commits the payment and then calls `notify()`. A Pey retry, or the next poll, hits `webhook_events` or `payments.transaction_id` and is discarded as a duplicate, so it does not notify.
- **Declaration:** `services/WhatsAppService.ts` stores the inbound message before the agent runs and before any reply. A Kapso retry is deduped by `whatsappMessageId`, so the client notice is never recomputed. This also covers the case already handled in code: when the owner's reply fails, the notice is deliberately skipped (`client.notify.skipped`).

Without a migration, a stronger guarantee is not possible. At-least-once delivery needs a persisted outbox or a "notified" flag written in the same transaction and drained by the jobs cron. That work is deferred (`docs/PENDIENTES.md`).

**Invariant:** a recorded payment is assumed to cover its charge in full. The commitment's paid amount advances by `charge.amountCents`, not by the settled cents. Partial payments are outside this model.

## 9. Logging

| Event | Fields |
| --- | --- |
| `client.notify.sent` | `kind`, `commitmentId`, `phoneTag` |
| `client.notify.failed` | `kind`, `commitmentId`, `phoneTag`, `status`/code |

`phoneTag` is the existing SHA-256 prefix from `lib/log.ts`. No full destination, no message body, and no raw provider error body are logged.

## 10. Kapso operations

- **Confirmed December 11, 2026:** the owner's phone and the client's test phone (`+52 669 272 7289`) both have active sandbox sessions, and the sandbox delivers to both. The older v0.2 note about a single recipient is obsolete.
- Sessions expire. Before a test or recording, both phones must be active; the client's phone reopens the 24-hour window by sending any message to the sandbox number. An activation code also counts as that message.
- The sandbox has no templates. If the window is closed, Meta rejects the send with error `131047`; Relay records `client.notify.failed` and continues.
- The destination is the number stored in the commitment. No deploy variable changes are required.

## 11. Acceptance criteria

1. A ten-digit client phone becomes `52` + ten digits; valid international forms are preserved; legacy `521` is normalized; invalid forms return `null`.
2. A deposit payment that moves the commitment to `confirmed` sends exactly one WhatsApp to the client, with the real deposit amount and the appointment date (in a normal run; see §8 for the at-most-once limit).
3. A balance payment that moves the commitment to `settled` sends exactly one WhatsApp to the client, with the real balance amount (in a normal run; see §8).
4. Duplicate webhook and polling deliveries for the same transaction send nothing.
5. A second payment against an already-`confirmed` commitment sends nothing **to the client**; the owner may still receive their existing message.
6. An appointment declared with no deposit sends the appointment confirmation once.
7. A failed client send leaves the payment and commitment intact, logs `client.notify.failed` with only status/code, and sends the owner the separate warning.
8. A demo QR payment (`commitmentId: null`) sends nothing.
9. The jury console never sends a client message.
10. A declaration with a missing or invalid phone is rejected with the clear message and persists nothing.
11. The owner's message arrives before the client's in both flows; the failure warning arrives after the owner's confirmation.
12. No log line contains the full phone, the message body, or the raw Kapso error body.
13. `npm run test:run`, `npx tsc --noEmit`, and `npm run build` pass.
14. A real $0.01 push to `6692727289` produces the client WhatsApp and the owner notification.

## 12. Risks

- **Sandbox window.** The most likely failure is a closed 24-hour window or an inactive session. The product degrades honestly: payment succeeds, client notice fails, owner is told.
- **Sandbox sessions expire.** Two recipients are confirmed, but both sessions must be active before a test; a dead session looks exactly like a delivery failure.
- **Demo polling races the webhook.** `/api/demo/state` can record a real push payment before Pey's webhook arrives. Without wiring the demo factory's `PaymentsService`, the webhook would see a duplicate and the client would never be notified. The wiring-only task exists specifically for this race.
- **Synchronous delay on a declaration.** The request still waits for the client send (up to five seconds), but the owner's reply is already sent, so the delay is invisible to the owner and bounded by the timeout.
- **Kapso HTTP 200 is not proof of delivery.** The sandbox does not report delivery status. A successful request is logged as `sent` even if Meta later drops it.
- **Partial payments.** The model assumes a payment covers its charge in full. Links are not recorded today, so the bug is latent; see FR-13.
- **Owner reply failure.** `WhatsAppService` stores the inbound message before replying; if the reply send fails, a retry is deduped and the client notice may be dropped. This is existing behavior, noted here, not fixed in this track.
- **Copy exception.** The plain copy contradicts `product-guidelines.md`; it is a deliberate, deferred decision.
- **Public demo statement.** The `/demo` live panel and the testing instructions claim the sandbox can only reach the owner. The testing instructions and the one-line panel copy are corrected; no other demo work is done.

## 13. Follow-ups

- Persist notification outcome and render a "Entregado / No entregado" state in the demo.
- Meta templates and a production number for real clients outside the 24-hour window.
- Client-initiated replies routed to the owner.
- Reminders and cancellations for the client, as a separate track.
- Optional presenter-only retry for a failed notification.
- Model partial payments before accepting links, so a confirmation can state an amount honestly.
- Apply `product-guidelines.md` formatting to these confirmations.
- Docs pass: `AGENTS.md` still calls `appointments` the central entity.
