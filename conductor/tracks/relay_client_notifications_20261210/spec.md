# Specification: Relay — Client Notifications on WhatsApp

## 1. Context

Relay currently closes the payment loop only with the **owner**. When a client pays a CoDi charge, the owner receives `✅ Ana pagó $150. Lugar apartado para …`. The client receives nothing from Relay: her only confirmation is the receipt inside her bank app, and the salon still has to answer "¿ya quedé?" by hand.

This track closes the other half of the loop: the client receives a WhatsApp message from Relay when her appointment is confirmed or settled.

It builds on the v0.2 CoDi track ([`relay_codi_payments_20261204`](../relay_codi_payments_20261204/index.md)). The deposit, balance, declaration, and notification plumbing already exists; this track adds a second recipient.

### Delivery reality

The hackathon runs on the **Kapso sandbox**, which has no Meta templates and only delivers free-form text to phones with an **active sandbox session** and inside the **24-hour customer-service window**. The client's test phone (`+52 669 272 7289`) already has an active session, so the functional risk is operational, not architectural.

There is no time to approve a Meta template before delivery. The implementation therefore stays on free-form text and treats a closed window (WhatsApp error `131047`) as an expected, non-fatal failure.

## 2. Locked decisions

| Decision | Choice |
| --- | --- |
| Channel | WhatsApp through the existing Kapso sandbox client. Free-form text only. |
| Scope | Real WhatsApp flow only. No `/demo` UI or state changes, no new environment variables, no database migration. |
| Trigger 1 | A newly recorded payment that moves `awaiting_deposit → confirmed` or `completed → settled`. |
| Trigger 2 | An appointment declared with **no deposit**, which is `confirmed` on creation. |
| Not notified | Demo QR payments, duplicate webhook/polling deliveries, payments that do not change status, cancellations, reminders. |
| Destination | `toMxInternational(commitment.clientPhone)` → `52` + the ten national digits. The test phone is `526692727289`. |
| Failure policy | Client notification never fails the payment or the declaration. The owner gets a short warning line. |
| Copy | Composed in code from committed data. Never written by the model. No emoji. |
| Persistence | None. The outcome is logged, not stored; the demo does not need it. |
| Demo | No visual change. Only `lib/demo/factory.ts` is wired with the same notifier so demo polling cannot swallow a real client payment. |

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
5. The client notifier sends Ana: `Hola Ana Gómez: recibimos tu anticipo de $150. Tu cita de Acrílicas quedó confirmada para jue 10 dic, 5:00 pm. Te esperamos.`
6. If step 5 fails, the owner's message gains: `No pude avisarle a Ana Gómez por WhatsApp. Revisa la sesión del sandbox.`

### Flow B — no deposit

1. Owner declares an appointment with `depositAmountCents = 0`.
2. The commitment is created directly in `confirmed`.
3. Ana receives: `Hola Ana Gómez: tu cita de Acrílicas quedó confirmada para jue 10 dic, 5:00 pm. Te esperamos.`
4. The owner's reply keeps its current summary; it only adds the warning line if the send failed.

### Flow C — balance settled

1. Owner says `Cóbrale el resto a Ana` and confirms with `SÍ`.
2. Ana approves the second CoDi push.
3. The commitment moves `completed → settled`.
4. Ana receives: `Hola Ana Gómez: recibimos tu pago de $300. Tu cita de Acrílicas del jue 10 dic, 5:00 pm quedó liquidada. Gracias.`

### Non-flow — public demo QR

A payment against the fixed `$0.01` demo QR has `commitmentId: null`. It updates the demo panel and **never** sends a client message.

## 4. Scope

### In scope

- `toMxInternational()` phone helper with unit tests.
- `ClientNotifier` module: copy, destination, send, result, structured logging.
- `PaymentsService` hook for status-changing payments, with owner-warning fallback.
- `AgentTools.declare` hook for zero-deposit appointments, with owner-warning fallback.
- Wiring in the three real entry points that build `PaymentsService` or the agent.
- Correction of the now-false "the sandbox only reaches the owner" copy in the testing instructions.
- Unit and integration tests.

### Out of scope

- Persisting notification status or adding a `client_notification` column.
- Delivery receipts or WhatsApp status webhooks.
- Retrying a failed notification automatically.
- Meta message templates or a production WhatsApp number.
- Two-way conversations with the client; inbound messages from her stay ignored by the owner allowlist.
- Reminder, cancellation, or rescheduling notices.
- Any visual or state change to `/demo`.

## 5. Functional requirements

- **FR-1 — Phone format.** `toMxInternational(value)` returns `52` + ten digits for a ten-digit national number, preserves a valid `52…`/`521…` value, and returns `null` for anything else. It never guesses a country code.
- **FR-2 — Notifier contract.** `ClientNotifier.notify(input)` returns `{ status: 'sent', messageId }` or `{ status: 'failed', error }`. It never throws. `messageId` is `null` when Kapso accepts the request without returning one.
- **FR-3 — Payment trigger.** The payments result carries a client-notification intent only when the recorded payment was newly created **and** the commitment status actually changed to `confirmed` or `settled`. Duplicates and non-advancing payments produce no intent.
- **FR-4 — Declaration trigger.** `declare` sends the appointment confirmation only when `depositAmountCents === 0`, after the commitment is persisted.
- **FR-5 — Amounts.** The amount in the client message is the business amount (`charge.amountCents`), never the settled cents. In demo mode the settled amount is `$0.01` while the client message must say the real deposit or balance.
- **FR-6 — Ordering.** Notifications run after the database transaction commits. Inside a single payment, the client message is attempted first; the owner message is sent afterwards so it can include the failure warning.
- **FR-7 — Failure isolation.** A failed client send is logged as `client.notify.failed` and never rolls back, retries, or changes the payment, charge, or commitment.
- **FR-8 — Owner warning.** When the client send fails, the owner's reply/message includes `No pude avisarle a <nombre> por WhatsApp. Revisa la sesión del sandbox.` When it succeeds, owner copy is unchanged.
- **FR-9 — Wiring.** The Pey webhook route, the WhatsApp webhook route, and the demo factory all use the notifier. The jury console does **not**: its read-only agent never sends to a real client.
- **FR-10 — Timeout.** The notifier's Kapso client uses `timeoutMs: 5_000` so a hung request cannot hold the owner's reply longer than five seconds.
- **FR-11 — Privacy.** Logs identify a destination only by `phoneTag`; the full phone number never appears in plain text.
- **FR-12 — No new configuration.** The destination travels inside the commitment. There is no `DEMO_CLIENT_PHONE`, no Vercel variable, and no migration.

## 6. Message copy

All variants are one paragraph, no emoji, in Mexican Spanish tuteo. `formatWhen` produces `jue 10 dic, 5:00 pm`; `formatPesos` produces `$150` or `$0.01`.

| Kind | Copy |
| --- | --- |
| `appointment` | `Hola Ana Gómez: tu cita de Acrílicas quedó confirmada para jue 10 dic, 5:00 pm. Te esperamos.` |
| `deposit` | `Hola Ana Gómez: recibimos tu anticipo de $150. Tu cita de Acrílicas quedó confirmada para jue 10 dic, 5:00 pm. Te esperamos.` |
| `balance` | `Hola Ana Gómez: recibimos tu pago de $300. Tu cita de Acrílicas del jue 10 dic, 5:00 pm quedó liquidada. Gracias.` |

`clientName` and `service` come from the commitment exactly as stored. The notifier never shortens the name to a first name.

## 7. Destination rules

Commitments store `client_phone` as ten digits because `declare_commitment` normalizes it with `toTenDigitPhone`.

| Input | Output | Why |
| --- | --- | --- |
| `6692727289` | `526692727289` | Normal stored form; add the country code. |
| `526692727289` | `526692727289` | Already international; keep it. |
| `5216692727289` | `5216692727289` | Some Mexican mobiles carry the extra `1`; keep the registered form. |
| `669272728` | `null` | Too short; do not guess. |
| `+1 669 272 7289` | `null` | Not a Mexican mobile; do not guess. |

When `toMxInternational` returns `null`, the notifier returns `{ status: 'failed', error: 'invalid_phone' }` without calling Kapso, and the owner sees the warning.

## 8. Idempotency and ordering

The two existing keys keep the notification exactly-once per transition:

1. `webhook_events.webhook_id` rejects the same Pey delivery.
2. `payments.transaction_id` rejects the same transfer arriving twice (webhook plus polling).

On top of that, the notifier only runs when `payments.createIfAbsent` returns `created: true` **and** `statusAfterPayment` changed the status. A second payment against a still-`awaiting_deposit` commitment does not re-notify; duplicate deliveries and a charge already `paid` do not notify at all.

All database writes commit first. The client and owner sends happen afterwards, outside the transaction, in that order.

## 9. Logging

| Event | Fields |
| --- | --- |
| `client.notify.sent` | `kind`, `commitmentId`, `phoneTag` |
| `client.notify.failed` | `kind`, `commitmentId`, `phoneTag`, `error` |

`phoneTag` is the existing SHA-256 prefix from `lib/log.ts`. No full destination and no message body are logged.

## 10. Kapso operations

- The owner's phone and the client's test phone (`+52 669 272 7289`) both have active sandbox sessions.
- Before a test or recording, the client's phone must send any message to the sandbox number to reopen the 24-hour window. An activation code also counts as that message.
- The sandbox has no templates. If the window is closed, Meta rejects the send with error `131047`; Relay records `client.notify.failed` and continues.
- The destination is the number stored in the commitment. No deploy variable changes are required.

## 11. Acceptance criteria

1. A ten-digit client phone becomes `52` + ten digits; valid international forms are preserved; invalid forms return `null`.
2. A deposit payment that moves the commitment to `confirmed` sends exactly one WhatsApp to the client, with the real deposit amount and the appointment date.
3. A balance payment that moves the commitment to `settled` sends exactly one WhatsApp to the client, with the real balance amount.
4. Duplicate webhook and polling deliveries for the same transaction send nothing.
5. A second payment against an already-`confirmed` commitment sends nothing.
6. An appointment declared with no deposit sends the appointment confirmation once.
7. A failed client send leaves the payment and commitment intact, logs `client.notify.failed`, and adds the warning line to the owner's message.
8. A demo QR payment (`commitmentId: null`) sends nothing.
9. The jury console never sends a client message.
10. `npm run test:run`, `npx tsc --noEmit`, and `npm run build` pass.
11. A real $0.01 push to `6692727289` produces the client WhatsApp and the owner notification.

## 12. Risks

- **Sandbox window.** The most likely failure is a closed 24-hour window or an inactive session. The product degrades honestly: payment succeeds, client notice fails, owner is told to check the sandbox.
- **Number shape.** Kapso may register the client as `52…` or `521…`. `DEMO_OWNER_PHONE` matching already tolerates both by comparing the last ten digits; the notifier preserves whichever full form the commitment carries. Verify once with a real send.
- **Demo polling races the webhook.** `/api/demo/state` can record a real push payment before Pey's webhook arrives. Without wiring the demo factory's `PaymentsService`, the webhook would see a duplicate and the client would never be notified. The wiring-only task exists specifically for this race.
- **Synchronous delay on a no-deposit declaration.** The owner's reply waits for the client send (up to five seconds). Acceptable for one message; the timeout bounds it.
- **Kapso HTTP 200 is not proof of delivery.** The sandbox does not report delivery status. A successful request is logged as `sent` even if Meta later drops it.
- **Public demo statement.** The `/demo` page and the testing instructions currently claim the sandbox can only reach the owner. The testing instructions are corrected in this track; the `/demo` copy is intentionally left untouched at the user's request.

## 13. Follow-ups

- Persist notification outcome and render a "Entregado / No entregado" state in the demo.
- Meta templates and a production number for real clients outside the 24-hour window.
- Client-initiated replies routed to the owner.
- Cancellation and reminder notices for the client.
- Optional presenter-only retry for a failed notification.
