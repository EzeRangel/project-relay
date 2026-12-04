# Specification: Relay × CoDi — Deposits and Payments over WhatsApp

## 1. Context

Relay pivots from an appointment-booking assistant to a **commitment and payment assistant** for small service businesses. The first vertical stays the same (nail salons and beauty), but the core object becomes a **Commitment**: a client, a service, a date, a total, and an optional deposit.

The forcing function is the **Hackatón México 2026 de Pey** (delivery Dec 12, 2026, results Dec 14). The same scope doubles as **Relay v0.2** for the first real user.

**Pitch thesis:** *"Se acabó el 'mándame captura del comprobante'."* The owner tells Relay how much to charge; the client receives a CoDi payment request in her bank app; the commitment is confirmed in seconds, without cash, CLABE messages, or fake screenshots.

## 2. Locked decisions

| Decision | Choice |
| --- | --- |
| Domain model | New `commitments` table. Do **not** rename `appointments`. |
| Booking FSM | Retired. `services/conversation/*` and the old booking flow are removed after the new flow works. |
| Reminder scheduler | Upstash QStash (Vercel Hobby cron is too limited). |
| Input modality | **Text only** for v1. No voice notes, no Whisper. |
| LLM | Google Gemini with function calling (`GEMINI_API_KEY`, `GEMINI_LLM_MODEL`). Budget: ~100 MXN of prepaid credit. |
| Deploy | Vercel. Public HTTPS URL required for Pey/Kapso webhooks and payment links. |
| Payment fallback | CoDi QR preferred; payment link if QR is not viable. Sent to the owner, never directly to the client. |
| Tenancy | Single tenant for the demo. One business, one owner allowlist, all charges to the Pey TEST account linked to the API key. |
| Pey amount unit | **MXN pesos** (decimal). Test amounts are **$0.01 MXN**, not 0.1 cents. |
| Pey bank account | `bankAccountId` is omitted; Pey uses the account linked to the API key (must be the TEST account). |
| Kapso | Sandbox number. No templates, one recipient (the owner). The client reminder is simulated in the panel. |
| Framework | Next.js 16 (already installed). Read `node_modules/next/dist/docs/` before writing route handlers. |

## 3. Actors and demo flow

- **Owner** (Ezequiel): talks to Relay on WhatsApp.
- **Client** (Ana): receives the CoDi request in her bank app; never talks to Relay in v1.
- **Panel** (`/demo`): projected during the pitch.

Demo path:

1. **Declare.** Owner sends: *"Ana Gómez, acrílicas el jueves a las 5, son 450, que deje 150 de anticipo, su cel 6691234567."*
2. **Interpret and confirm.** The agent extracts the data and replies with a summary: *"Ana Gómez · Acrílicas · jue 5:00 pm · total $450 · anticipo $150 · 669 123 4567. ¿Le mando el cobro del anticipo? Responde SÍ."*
3. **Charge the deposit.** On `SÍ`, the backend calls `POST /codi/pn`; the client receives the CoDi push in her bank app. **This is the central demo moment.**
4. **Confirm.** The client approves; Pey sends `codi.pn.payment_received` (or polling detects it). The owner receives: *"✅ Ana pagó $150. Lugar apartado para el jue 5:00 pm. Folio 1234…"* The commitment becomes `CONFIRMED`.
5. **Remind.** Relay shows the reminder in the panel (and may send a copy to the owner). A real WhatsApp reminder to the client requires a production number and an approved UTILITY template, which the sandbox does not support.
6. **Charge the balance.** Owner writes *"Cóbrale el resto a Ana"*. The agent computes $300 in code, asks for `SÍ`, and sends another CoDi push.
7. **Summary.** Owner writes *"¿Cómo voy esta semana?"* and receives collected, pending, debtors, and avoided no-shows.

Alternative paths (at least one must work in the demo):

- Client has no CoDi or the charge expires → owner receives a CoDi QR or payment link to forward.
- Owner writes *"Ana canceló"* → commitment cancelled and the deposit is shown as collected.

## 4. Scope

### In scope

- Owner-only WhatsApp inbound/outbound through Kapso (text).
- Gemini agent with deterministic tools.
- Commitments, charge drafts, charges, and webhook events.
- CoDi push charges, QR/link fallback, transaction polling.
- Deposit and balance flows.
- Weekly summary.
- QStash reminder job and demo trigger.
- `/demo` panel with 2-second polling and reset.
- Rehearsal mode with a fake Pey client.

### Out of scope

- Refunds (manual only; Pey does not expose them in the public API).
- Multi-business / multi-account.
- CFDI invoicing.
- Full calendar or scheduling UI.
- Voice notes and transcription.
- WhatsApp templates (sandbox does not support them).
- Client-initiated WhatsApp conversations.

## 5. Functional requirements

- **FR-1 — Inbound owner message.** `POST /api/whatsapp/webhook` verifies the Kapso signature, ignores any sender not in `DEMO_OWNER_PHONE`, deduplicates by WhatsApp message ID, persists the message, and forwards it to the agent.
- **FR-2 — Declare commitment.** The `declare_commitment` tool creates a `Commitment` in `DRAFT`. The phone is normalized to 10 digits; missing data is requested by the agent.
- **FR-3 — Draft charge.** `draft_charge` creates a `ChargeDraft` in `PENDING_OWNER`. The amount is computed in code (`deposit` or `total − paid`), never by the LLM.
- **FR-4 — Owner confirmation.** Only `confirmDraft` can move a draft to `CONFIRMED`. It requires an owner message matching `/^(s[ií]|sí+|dale|va|confirmo)\b/i` that arrives **after** the draft was created. The LLM cannot confirm.
- **FR-5 — Execute charge.** `executeCharge` is the only function that calls Pey `POST /codi/pn`. It requires a `CONFIRMED` draft, locks the row with `SELECT … FOR UPDATE`, and creates a `Charge` in `PENDING`.
- **FR-6 — Payment confirmation.** `POST /api/pey/webhook` verifies the Standard Webhooks signature over the raw body, deduplicates by `webhook-id`, marks the `Charge` as `PAID`, advances the `Commitment`, and notifies the owner via Kapso.
- **FR-7 — Polling fallback.** `refreshPendingPayments()` calls `GET /transaction/{id}` for every `PENDING` charge. It runs on every `/api/demo/state` request and on `payment_status`.
- **FR-8 — Fallback.** `charge_fallback` creates a CoDi QR (`POST /codi/qr`) or a payment link (`POST /payment-link/create`) for the same amount and sends it to the owner.
- **FR-9 — Balance and summary.** `Cóbrale el resto` computes `total − paid` in code. `weekly_summary` returns collected, pending, debtors, and avoided no-shows.
- **FR-10 — Reminders.** QStash schedules `/api/jobs/reminder` at `scheduledAt − defaultReminderHours`. The handler deduplicates via the `jobs` table and, on sandbox, records the reminder for the panel instead of sending it to the client.
- **FR-11 — Demo panel.** `/demo` shows the owner conversation, commitments, and the charge timeline. `/api/demo/state` returns the aggregated state; `/api/demo/reset` clears demo data; `/api/demo/fire-reminder` forces a reminder.
- **FR-12 — Rehearsal.** `REHEARSAL=1` swaps Pey for an in-memory fake so the whole flow can be rehearsed without real money.

## 6. Data model

Money is stored as **integer cents** in Postgres and converted to MXN decimals only at the Pey boundary.

### `commitments`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | serial PK | |
| `business_id` | integer FK | Single demo business |
| `client_name` | text | |
| `client_phone` | text | 10 digits |
| `service` | text | |
| `scheduled_at` | timestamp | Business timezone (`America/Mazatlan`) |
| `total_amount_cents` | integer | |
| `deposit_amount_cents` | integer | 0 = no deposit |
| `paid_amount_cents` | integer | Derived from paid charges; cached for reads |
| `status` | text enum | `DRAFT`, `AWAITING_DEPOSIT`, `CONFIRMED`, `COMPLETED`, `SETTLED`, `CANCELLED`, `NO_SHOW` |
| `created_at`, `updated_at` | timestamps | |

### `charge_drafts`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | serial PK | |
| `commitment_id` | integer FK | |
| `kind` | text enum | `DEPOSIT`, `BALANCE` |
| `amount_cents` | integer | Computed in code |
| `concept` | text | ≤ 40 characters |
| `status` | text enum | `PENDING_OWNER`, `CONFIRMED`, `REJECTED`, `EXECUTED` |
| `confirmed_by_message_id` | text | WhatsApp message that said `SÍ` |
| `created_at`, `updated_at` | timestamps | |

### `charges`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | serial PK | |
| `draft_id` | integer FK | |
| `commitment_id` | integer FK | |
| `method` | text enum | `CODI_PN`, `CODI_QR`, `LINK` |
| `pey_transaction_id` | text | ULID |
| `codi_id` | text | Present for push charges |
| `amount_cents` | integer | |
| `status` | text enum | `PENDING`, `PAID`, `EXPIRED`, `FAILED` |
| `expires_at` | timestamp | 360 s from creation |
| `date_paid` | timestamp | From webhook/polling |
| `raw` | jsonb | Last Pey payload |
| `created_at`, `updated_at` | timestamps | |

### `webhook_events`

| Column | Type | Notes |
| --- | --- | --- |
| `webhook_id` | text PK | Pey `webhook-id` / Kapso id |
| `source` | text enum | `pey`, `kapso` |
| `type` | text | |
| `payload` | jsonb | |
| `received_at` | timestamp | |

### `jobs` (existing)

Reused for reminder deduplication: `type = 'commitment.reminder'`, `payload = { commitmentId }`.

### Status transitions

- `DRAFT → AWAITING_DEPOSIT` when the deposit charge is executed.
- `AWAITING_DEPOSIT → CONFIRMED` when the deposit charge is `PAID`.
- `CONFIRMED → COMPLETED` when the balance charge is executed.
- `COMPLETED → SETTLED` when the balance charge is `PAID`.
- `deposit_amount_cents = 0` → `CONFIRMED` immediately on declaration.
- Any state → `CANCELLED` / `NO_SHOW` by owner command.

## 7. Integrations

### Pey (payments)

Verified from `docs.pey.mx` and `openapi.json`:

- Base URL: `https://api.pey.mx`. Production only, no sandbox.
- Auth: `Authorization: Bearer <PEY_API_KEY>`.
- `POST /codi/pn`: `amount` (MXN, > 0, ≤ 1,000,000), `phoneNumber` (`^[0-9]{10}$`), `concept`, `expiration` (≥ 360, default 360), `numRef` (`^[0-9]{1,7}$`), optional `bankAccountId`, optional `metadata`. Returns `{ transactionId, codiId }`.
- `POST /codi/qr`: `amount`, `concept` (≤ 40), `generateImage`. Returns `{ id, qrString, qrImage }`.
- `POST /payment-link/create`: `amount`, `successUrl`, `backUrl` (HTTPS). Returns `{ id, url }`.
- `GET /transaction/{id}`: `status` (`PENDING` | `PAID`), `paymentMethod`, `payableType`, `datePaid`.
- Webhook event: `codi.pn.payment_received`, signed with Standard Webhooks. One webhook per API key; the secret is created/rotated in `portal.pey.mx/developers`.
- Test strategy: `$0.01 MXN` charges to the TEST account. Payments to that account are not refunded.
- `bankAccountId` is optional; omitting it charges the account linked to the API key. Confirm in the portal that this is the TEST account.

### Kapso (WhatsApp)

Verified with the CLI and docs:

- Project `Relay-Test`, sandbox number `+56920403095`.
- Sandbox limitations: **no templates**, **one recipient** (the phone number activated in the sandbox session), text and interactive messages supported.
- The owner must activate a sandbox session (6-character code) before any outbound message.
- Webhook event: `whatsapp.message.received`; signatures use the webhook `secret_key`.
- An inactive webhook already exists pointing to a Tailscale URL; it will be repointed to the Vercel deployment.
- Outbound text uses the Kapso HTTP API (no SDK dependency required).

### Gemini (LLM)

- `GEMINI_API_KEY`, `GEMINI_LLM_MODEL`.
- Function calling is required. If the chosen model does not support tools reliably, fall back to strict JSON output parsed in code.
- The LLM never computes amounts, phones, or confirmations.
- Log token usage; budget is ~100 MXN.

### QStash (scheduling)

- Schedule a callback to `/api/jobs/reminder` at `scheduledAt − defaultReminderHours`.
- Verify QStash signing keys on the callback.
- Deduplicate with the `jobs` table.

## 8. API surface

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/whatsapp/webhook` | POST | Kapso inbound; verify signature, allowlist, dedupe, run agent |
| `/api/pey/webhook` | POST | Pey payment events; verify raw-body signature, dedupe, update charge |
| `/api/demo/state` | GET | Aggregated demo state for the panel; triggers `refreshPendingPayments()` |
| `/api/demo/reset` | POST | Delete demo commitments and charges |
| `/api/demo/fire-reminder` | POST | Force a reminder for the demo |
| `/api/jobs/reminder` | POST | QStash callback for reminders |
| `/demo` | GET | Projector panel |

## 9. Security and deterministic guardrails

- **Owner allowlist.** Only `DEMO_OWNER_PHONE` can trigger tools. Any other sender is ignored (and optionally logged).
- **No charge without `SÍ`.** The only path to `createPushCharge` is `executeCharge`, which requires a `CONFIRMED` draft. `confirmDraft` is the only function that sets `CONFIRMED`, and it requires an owner message matching the confirmation regex after the draft exists.
- **Amount and phone come from the database**, never from LLM output at execution time.
- **Row locking.** `executeCharge` uses a transaction with `SELECT … FOR UPDATE` on the draft to prevent double charges.
- **Idempotency.** Pey webhooks are deduplicated by `webhook-id`; Kapso messages by WhatsApp message ID; charges by draft ID.
- **Webhook signatures.** Pey uses Standard Webhooks over the raw body. Kapso uses its `secret_key`. Invalid signatures return 401.
- **No secrets in the repo.** `.env.example` documents variable names only.
- **Prompt injection test.** A message from a non-owner cannot create or change a charge; a malicious owner message cannot bypass the `SÍ` requirement.

## 10. Demo panel (`/demo`)

Three columns, large typography:

1. **Owner WhatsApp:** mirror of the conversation (text only).
2. **Commitments:** cards with client, service, time, and a payment bar (deposit and balance) that changes color by status.
3. **Current charge:** timeline `Draft → Owner said SÍ → CoDi push sent (folio) → Client approved → PAID`, with a 6-minute expiration counter. On `PAID`: green animation and *"Sin captura de pantalla."*

Footer: collected this week, pending, and avoided no-shows.

Polling every 2 seconds; no SSE or long-lived processes.

## 11. Environment variables

```
# Existing
DATABASE_URL=
PEY_API_KEY=
KAPSO_API_KEY=
DEMO_OWNER_PHONE=
GEMINI_API_KEY=
GEMINI_LLM_MODEL=

# New
PEY_WEBHOOK_SECRET=
PEY_BANK_ACCOUNT_ID=          # optional; omit to use the linked account
KAPSO_WEBHOOK_SECRET=         # from the Kapso webhook
KAPSO_PHONE_NUMBER_ID=597907523413541
QSTASH_TOKEN=
QSTASH_CURRENT_SIGNING_KEY=
QSTASH_NEXT_SIGNING_KEY=
DEMO_AMOUNT_OVERRIDE_CENTS=1  # 1 cent = $0.01 MXN
CODI_EXPIRATION_SECONDS=360
REHEARSAL=0
NEXT_PUBLIC_APP_URL=          # HTTPS Vercel URL
```

## 12. Non-functional requirements

- **Latency:** `SÍ` → CoDi notification < 5 s; payment → owner confirmation < 10 s.
- **Idempotency:** no double charges, no duplicate webhook processing.
- **Logs:** structured JSON including the Pey `requestId`.
- **Build:** `npm run build` must pass (currently blocked by a type error in `ConversationEngine.ts:310`).
- **Tests:** unit tests for services and guardrails; integration tests for repositories when `NEON_API_KEY` is available.
- **Deploy:** Vercel with all environment variables configured; webhooks pointed at the deployment URL.

## 13. Acceptance criteria

1. A complete text declaration creates a `DRAFT` commitment with the correct fields. Missing data is requested by the agent.
2. **Without an owner `SÍ`, no code path reaches `createPushCharge`** (covered by a test).
3. With `SÍ`, the client receives a CoDi push for the exact amount (or the override).
4. When the client approves, the owner receives the confirmation with the folio in < 10 s, the commitment becomes `CONFIRMED`, and the panel updates via webhook or polling.
5. `Cóbrale el resto a X` computes the balance in code and repeats the flow; on payment the commitment becomes `SETTLED`.
6. An expired charge or a client without CoDi produces a QR or payment link for the owner to forward, and the payment reconciles.
7. `¿Cómo voy esta semana?` returns correct totals.
8. An invalid webhook signature is rejected. A prompt-injection attempt cannot change the amount or phone (covered by a test).
9. The reminder job fires through QStash; on sandbox it is recorded in the panel as simulated, and the limitation is explained in the pitch.
10. `POST /api/demo/reset` clears demo data and the panel returns to an empty state.

## 14. Risks and open questions

- **Kapso sandbox is single-recipient.** The client cannot receive WhatsApp reminders in the demo. Mitigation: panel simulation and pitch explanation.
- **Pey is production-only.** Real money moves. Use $0.01 and confirm the linked account is TEST.
- **Test payer.** A second person with CoDi, a different bank, and availability during the demo is required.
- **Pey webhook secret.** It must be created in the portal after the Vercel URL exists.
- **`NEON_API_KEY` is missing** from `.env.local`; integration tests cannot run until it is provided.
- **Gemini tool-calling reliability** and the 100 MXN budget.
- **Deadline.** Delivery Dec 12; target a working demo by Dec 11 and keep Dec 12 as buffer.
- **Exact delivery time and format** of the hackathon are still unknown.

## 15. Delivery plan (8 days)

| Day | Focus |
| --- | --- |
| Fri Dec 4 | Spec/plan, build green, Vercel skeleton, Pey webhook setup |
| Sat Dec 5 | Data model, repositories, Kapso inbound/outbound |
| Sun Dec 6 | Pey client, charges service, guardrails |
| Mon Dec 7 | Gemini agent and tools |
| Tue Dec 8 | Pey webhook, polling, notifications |
| Wed Dec 9 | QStash reminders, panel, reset |
| Thu Dec 10 | Legacy FSM removal, E2E with $0.01, fallback |
| Fri Dec 11 | Rehearsal, video, pitch, buffer |
| Sat Dec 12 | Delivery |
