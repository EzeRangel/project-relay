# Specification: Relay — Commitments and CoDi Deposits over WhatsApp

## 1. Context

Relay pivots from an appointment-booking assistant to a **commitment and payment assistant** for small service businesses. The first vertical stays the same (nail salons and beauty), but the core object becomes a **Commitment**: a client, a service, a date, a total, and an optional deposit.

The forcing function is the **Hackatón México 2026 de Pey**. The same scope doubles as **Relay v0.2** for the first real user.

**Pitch thesis:** *"Se acabó el 'mándame captura del comprobante'."* The owner tells Relay how much to charge; the client receives a CoDi payment request in her bank app; the commitment is confirmed in seconds, without cash, CLABE messages, or fake screenshots.

### Delivery reality

The hackathon does **not** ask for a live pitch. It asks for four artifacts submitted through the Portal at **`pey.build`** (rules §10):

1. **Public demo** — a link anyone can open without an invitation, showing the project working.
2. **Video ≤ 3 minutes** — the full CoDi charge flow, from generating the payment request to the project reacting to its result.
3. **Testing instructions** — at most 1000 words.
4. **Declaration of prior work** — what existed before November 14 and what was built during the hackathon (§9.2).

Hard dates: **postulation closes December 10 at 23:59** (a project not postulated cannot be delivered, even if finished) and **delivery closes December 12 at 23:59**. Both in Mexico City time.

### How it is judged (§11.2)

| Criterion | Weight |
| --- | --- |
| Use of CoDi and the Pey API — works, clear to the payer, exploits what CoDi allows | 30% |
| Impact and relevance | 25% |
| Technical execution | 15% |
| Experience and design, including the moment of paying | 15% |
| Originality | 15% |

The jury may also request a **live demo of up to 20 minutes** between delivery and results (§11.6). The public demo is therefore both the submission and the live-demo tool.

## 2. Locked decisions

| Decision | Choice |
| --- | --- |
| Domain model | New `commitments` table. Do **not** rename `appointments`. |
| Charge vs payment | A charge is a payment *request*; a payment is a settled transfer. One charge may receive many payments. See `docs/adr/0002-cobro-no-es-pago.md`. |
| Booking FSM | Retired. Only the old `/api/webhook` route is removed; orphaned services are cleaned after the hackathon. |
| Reminders | Out of scope for v0.2. No QStash, no `commitment.reminder` job, no `NO_SHOW` state. |
| Input modality | Text only. No voice notes, no Whisper. |
| LLM | Google Gemini for free-form text. The five commands of the demo script are intercepted by a deterministic layer so the demo never depends on the model. |
| Deploy | Vercel, pointing at a **persistent** database (never an ephemeral test branch). |
| Payment surface | Push CoDi is proven in the video. A **fixed QR** is the public, jury-operable surface. |
| Tenancy | Single tenant for the demo. One business, one owner allowlist. |
| Pey amount unit | **MXN pesos** (decimal). Every real charge is **$0.01 MXN**. |
| Pey bank account | The test account is registered and linked to the API key; `bankAccountId` is omitted. |
| Kapso | Sandbox number. No templates, one recipient (the owner). |
| Framework | Next.js 16 (already installed). Read `node_modules/next/dist/docs/` before writing route handlers. |

## 3. Actors and flows

- **Owner** (Ezequiel): talks to Relay on WhatsApp.
- **Client** (Ana): receives the CoDi request in her bank app; never talks to Relay in v1.
- **Jury**: opens the public demo, pays the demo QR, watches the panel react.

### Private flow (recorded for the video)

1. **Declare.** Owner sends: *"Ana Gómez, acrílicas el jueves a las 5, son 450, que deje 150 de anticipo, su cel 6691234567."*
2. **Interpret and confirm.** The agent extracts the data and replies with a summary: *"Ana Gómez · Acrílicas · jue 5:00 pm · total $450 · anticipo $150 · 669 123 4567. ¿Le mando el cobro del anticipo? Responde SÍ."*
3. **Charge the deposit.** On `SÍ`, the backend calls `POST /codi/pn`; the payer receives the CoDi push. **This is the central demo moment.**
4. **Confirm.** The payer approves; Pey sends `codi.pn.payment_received` (or polling detects it). The owner receives: *"✅ Ana pagó $150. Lugar apartado para el jue 5:00 pm. Folio 1234…"* The commitment becomes `CONFIRMED`.
5. **Charge the balance.** Owner writes *"Cóbrale el resto a Ana"*. The agent computes $300 in code, asks for `SÍ`, and sends another CoDi push.
6. **Summary.** Owner writes *"¿Cómo voy esta semana?"* and receives collected, pending, debtors, and avoided no-shows.

### Public flow (the jury)

1. The page shows a **fixed QR for $0.01** with a readable concept, alongside the recorded owner conversation and the commitment cards.
2. A visitor scans it with any bank app and pays.
3. The webhook arrives, a `Payment` is recorded, and the panel updates within two seconds: *"Pago recibido · $0.01 · 19:42:07"*.

The public flow uses the QR because it needs nothing from the payer but a bank app. A push requires a phone registered in Banxico's CoDi directory, which the jury does not have.

Alternative paths:

- Charge expires or payer has no CoDi → the owner receives a CoDi QR or payment link to forward.
- Owner writes *"Ana canceló"* → commitment cancelled, deposit shown as collected.

## 4. Scope

### In scope

- Owner-only WhatsApp inbound/outbound through Kapso (text).
- Gemini agent with deterministic tools, plus a deterministic command layer for the demo script.
- Commitments, charge drafts, charges, payments, and webhook events.
- CoDi push charges, fixed demo QR, QR/link fallback, transaction polling.
- Deposit and balance flows.
- Weekly summary.
- Public demo: fixed QR, canned command console, live payment feed.
- Rehearsal mode with a fake Pey client.
- Delivery artifacts: video, testing instructions, prior-work declaration.

### Out of scope

- Reminders and any scheduling infrastructure (QStash).
- `NO_SHOW` handling.
- Refunds (manual only; Pey does not expose them).
- Multi-business / multi-account.
- CFDI invoicing.
- Full calendar or scheduling UI.
- Voice notes and transcription.
- WhatsApp templates (sandbox does not support them).
- Client-initiated WhatsApp conversations.
- Full removal of the legacy conversation services.

## 5. Functional requirements

- **FR-1 — Inbound owner message.** `POST /api/whatsapp/webhook` verifies the Kapso signature, ignores any sender not in `DEMO_OWNER_PHONE`, deduplicates by WhatsApp message ID, persists the message, and forwards it to the agent.
- **FR-2 — Declare commitment.** The `declare_commitment` tool creates a `Commitment` in `DRAFT`. The phone is normalized to 10 digits; missing data is requested by the agent.
- **FR-3 — Draft charge.** `draft_charge` creates a `ChargeDraft` in `PENDING_OWNER`. The amount is computed in code (`deposit` or `total − paid`), never by the LLM.
- **FR-4 — Owner confirmation.** Only `confirmDraft` can move a draft to `CONFIRMED`. It requires an owner message matching `/^(s[ií]|sí+|dale|va|confirmo)\b/i` that arrives **after** the draft was created. The LLM cannot confirm.
- **FR-5 — Execute charge.** `executeCharge` is the only function that calls Pey `POST /codi/pn`. It requires a `CONFIRMED` draft, locks the row with `SELECT … FOR UPDATE`, and creates a `Charge` in `PENDING` with `amount_cents` (business) and `charged_amount_cents` (what Pey sees).
- **FR-6 — Payment confirmation.** `POST /api/pey/webhook` verifies the Standard Webhooks signature over the raw body, deduplicates by `transactionId` and `webhook-id`, records a `Payment`, advances the `Commitment`, and notifies the owner via Kapso.
- **FR-7 — Polling fallback.** `refreshPendingPayments()` calls `GET /transaction/{id}` for every `PENDING` charge. It runs on `/api/demo/state` at most once every 10 seconds and whenever `payment_status` is invoked.
- **FR-8 — Fallback.** `charge_fallback` creates a CoDi QR (`POST /codi/qr`) or a payment link (`POST /payment-link/create`) for the same amount and sends it to the owner.
- **FR-9 — Balance and summary.** `Cóbrale el resto` computes `total − paid` in code. `weekly_summary` returns collected, pending, debtors, and avoided no-shows.
- **FR-10 — Deterministic command layer.** The five commands of the demo script are matched by explicit patterns before the model is invoked. If Gemini is unavailable, the demo still completes.
- **FR-11 — Public demo panel.** `/demo` shows the owner conversation, the commitment cards, the live payment feed, and the fixed demo QR. `/api/demo/state` returns the aggregated state.
- **FR-12 — Jury console.** Three buttons replay canonical owner commands against the real backend; the reply is rendered in the page with a visible note explaining that the WhatsApp sandbox reaches only the owner's phone.
- **FR-13 — Demo QR.** `GET /api/demo/qr` returns the fixed $0.01 QR (`expiration: 0`), creating it once and reusing it. Every payment against it is recorded as a `Payment` on a charge with no commitment.
- **FR-14 — Hardening.** `/api/demo/reset` requires `DEMO_RESET_TOKEN`. Pey polling is cached and only runs when a charge is `PENDING`. `/api/demo/command` is rate limited.
- **FR-15 — Rehearsal.** `REHEARSAL=1` swaps Pey for an in-memory fake so the whole flow can be rehearsed without real money.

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
| `paid_amount_cents` | integer | Cache derived from payments |
| `status` | text enum | `draft`, `awaiting_deposit`, `confirmed`, `completed`, `settled`, `cancelled` |
| `created_at`, `updated_at` | timestamps | |

### `charge_drafts`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | serial PK | |
| `commitment_id` | integer FK | |
| `kind` | text enum | `deposit`, `balance` |
| `amount_cents` | integer | Computed in code |
| `concept` | text | ≤ 40 characters |
| `status` | text enum | `pending_owner`, `confirmed`, `rejected`, `executed` |
| `confirmed_by_message_id` | text | WhatsApp message that said `SÍ` |
| `created_at`, `updated_at` | timestamps | |

### `charges`

A charge is a payment *request*. It is not a payment.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | serial PK | |
| `draft_id` | integer FK | Nullable: demo charges have no draft |
| `commitment_id` | integer FK | **Nullable**: demo charges have no commitment |
| `method` | text enum | `codi_pn`, `codi_qr`, `link` |
| `amount_cents` | integer | What the client owes |
| `charged_amount_cents` | integer | What was sent to Pey (1 cent in demo mode) |
| `concept` | text | ≤ 40 characters |
| `pey_charge_id` | text | `codiId` for push, `id` for QR and link |
| `pey_transaction_id` | text | Correlates push webhooks; null until known |
| `status` | text enum | `pending`, `paid`, `expired`, `failed` |
| `expires_at` | timestamp | 360 s for push; **null** for the demo QR |
| `created_at`, `updated_at` | timestamps | |

### `payments`

One row per settled transfer. Several rows may point at the same charge.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | serial PK | |
| `charge_id` | integer FK | |
| `transaction_id` | text unique | Pey ULID; the idempotency key |
| `amount_cents` | integer | What actually arrived |
| `date_paid` | timestamp | From `datePaid` (unix seconds) |
| `source` | text enum | `webhook`, `polling` || `created_at` | timestamp | |

### `webhook_events`

| Column | Type | Notes |
| --- | --- | --- |
| `webhook_id` | text PK | Pey `webhook-id` / Kapso id |
| `source` | text enum | `pey`, `kapso` |
| `type` | text | |
| `payload` | jsonb | **Allowlisted fields only**; never `metadata.clabe` |
| `received_at` | timestamp | |

### Status transitions

- `draft → awaiting_deposit` when the deposit charge is executed.
- `awaiting_deposit → confirmed` when a payment covers the deposit.
- `confirmed → completed` when the balance charge is executed.
- `completed → settled` when a payment covers the balance.
- `deposit_amount_cents = 0` → `confirmed` immediately on declaration.
- Any state → `cancelled` by owner command.

A one-shot charge (push or link) moves to `paid` when its first payment arrives, and to `expired` when `expires_at` passes with no payment. A reusable QR stays `pending` because it remains payable; its payments are the record.

## 7. Integrations

### Pey (payments)

Verified against `docs.pey.mx` and `openapi.json`:

- Base URL: `https://api.pey.mx`. Production only, no sandbox.
- Auth: `Authorization: Bearer <PEY_API_KEY>`. **The API key must be linked to a CoDi payment account**, otherwise every CoDi call fails with `INVALID_STATE` / "API key does not have CoDi enabled".
- `POST /codi/pn`: `amount` (MXN, > 0, ≤ 1,000,000), `phoneNumber` (`^[0-9]{10}$`), `concept`, `expiration` (≥ 360, default 360), `numRef` (`^[0-9]{1,7}$`), optional `bankAccountId` (must be `codiStatus: ACTIVE`), optional `metadata` (≤ 50 scalar pairs). Returns `{ transactionId, codiId }`.
- `POST /codi/qr`: `amount`, `concept` (≤ 40), `expiration` (**0 = never expires**, minimum 360 when set), `numRef`, `generateImage`, optional `metadata`. **A QR can be paid more than once until it expires.** Returns `{ id, qrString, qrImage }`.
- `POST /payment-link/create`: `amount`, `successUrl`, `backUrl` (HTTPS). Returns `{ id, url }`.
- `GET /transaction/{id}`: `status` (`PENDING` | `PAID`), `paymentMethod`, `payableType`, `datePaid`.
- Webhooks: `codi.pn.payment_received` and `codi.qr.payment_received`, signed with Standard Webhooks. One webhook per API key. The payload includes `metadata` (and, for push, the payer's `clabe` inside it — never stored).
- Test bank account: CLABE `012180015826225713`, active immediately, **payments are not refunded**.
- No list endpoint for bank accounts; the ULID comes from the portal or the `POST /bank-account` response.

**Verified on December 4, 2026:** a $0.01 push reached the owner's phone and was approved. The push path, the API key, the CoDi directory entry and the payment webhook all work.

Observed webhook, `codi.pn.payment_received`:

- Headers: `webhook-id: msg_<64 hex>`, `webhook-timestamp: <unix seconds>`, `webhook-signature: v1,<base64 HMAC-SHA256>`, `user-agent: python-requests/2.32.3`.
- The signed content is `{id}.{timestamp}.{rawBody}`; the secret is `whsec_` + base64, decoded before use.
- `amount` is a JSON **number** (0.01), not a string. Convert with `Math.round(amount * 100)`.
- `datePaid` is in **Unix seconds**.
- `bankAccountId` arrives as **`null`** when it was omitted, despite the docs saying it is absent.
- `metadata` carries `accountType`, `bankCode`, `clabe`, `description`, `numRef`, `trackingKey`. Only `description` and `numRef` are safe to keep; `clabe` and `trackingKey` are never stored.


### Kapso (WhatsApp)

- Project `Relay-Test`, sandbox number `+56920403095`, phone number id `597907523413541`.
- Sandbox limitations: **no templates**, **one recipient** (the phone activated in the sandbox session), text and interactive messages.
- The owner must activate a sandbox session (6-character code) before any outbound message. Sessions expire; reactivate immediately before recording.
- Webhook event: `whatsapp.message.received`; signatures use the webhook `secret_key`.

**Verified on December 4, 2026:**

- Outbound send works: `POST https://api.kapso.ai/meta/whatsapp/v24.0/597907523413541/messages` with `X-API-Key`, HTTP 200, body `{ messages: [{ id: "wamid..." }] }`.
- The sandbox session was active, so no code was needed at send time.
- Mexico mobile numbers gain a `1` after the country code: sending to `526674794283` resolves to `wa_id: 5216674794283`. Inbound `from` may carry that `1`, so senders are matched by the **last ten digits**, never by the full string.
- The existing webhook (`a720bf48-f8a7-40bf-a68d-1d368720a17b`) is **inactive**, subscribes to `whatsapp.message.received`, and still points to the Tailscale URL. Its `secret_key` is a 64-character hex string, already stored locally.
- Webhooks can be listed and updated through the Platform API (`/platform/v1/whatsapp/phone_numbers/{id}/webhooks`), so repointing does not require the dashboard.
- The local end-to-end path was exercised on December 4: a payload signed with the real `secret_key` was posted to `POST /api/whatsapp/webhook`, the inbound message was persisted, and Kapso accepted the reply (`wamid` returned and stored).
- The webhook URL now points to `https://project-relay-omega.vercel.app/api/whatsapp/webhook` but stays **inactive** until the deployment carries the same secret, so no delivery is lost to a 404.

### Gemini (LLM)

- `GEMINI_API_KEY`, `GEMINI_LLM_MODEL`.
- Function calling required. If the model does not support tools reliably, fall back to strict JSON parsed in code.
- The LLM never computes amounts, phones, or confirmations.
- Log token usage; budget is ~100 MXN.

## 8. API surface

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/whatsapp/webhook` | POST | Kapso inbound; verify signature, allowlist, dedupe, run agent |
| `/api/pey/webhook` | POST | Pey payment events; verify raw-body signature, dedupe, record payment |
| `/api/demo/state` | GET | Aggregated demo state; refreshes pending payments at most every 10 s |
| `/api/demo/qr` | GET | Returns (and lazily creates) the fixed $0.01 demo QR |
| `/api/demo/command` | POST | Runs a canonical owner command for the jury console |
| `/api/demo/reset` | POST | Deletes demo data; requires `DEMO_RESET_TOKEN` |
| `/demo` | GET | Public demo page |

## 9. Security and deterministic guardrails

- **Owner allowlist.** Only `DEMO_OWNER_PHONE` can trigger tools. Any other sender is ignored (and optionally logged).
- **No charge without `SÍ`.** The only path to `createPushCharge` is `executeCharge`, which requires a `CONFIRMED` draft. `confirmDraft` is the only function that sets `CONFIRMED`, and it requires an owner message matching the confirmation regex after the draft exists.
- **Amount and phone come from the database**, never from LLM output at execution time.
- **Row locking.** `executeCharge` uses a transaction with `SELECT … FOR UPDATE` on the draft to prevent double charges.
- **Idempotency.** Payments are deduplicated by `transactionId`; Kapso messages by WhatsApp message ID; charges by draft ID.
- **Webhook signatures.** Pey uses Standard Webhooks over the raw body. Kapso uses its `secret_key`. Invalid signatures return 401.
- **Payer data.** Only an allowlisted set of webhook fields is persisted. The payer's CLABE is never stored (rules §8.6).
- **Public endpoints.** Reset requires a token. Pey polling is cached and gated on `PENDING` charges. The command endpoint is rate limited, so a public visitor cannot drain the Gemini budget.
- **No secrets in the repo.** `.env.example` documents variable names only.
- **Prompt injection test.** A message from a non-owner cannot create or change a charge; a malicious owner message cannot bypass the `SÍ` requirement.

## 10. Public demo (`/demo`)

Three zones plus a footer, large typography, readable from a link on a laptop:

1. **Owner WhatsApp:** the recorded conversation, text only, with a note explaining that the sandbox number reaches a single phone.
2. **Commitments:** cards with client, service, time, and a payment bar that changes color by status.
3. **Live charge:** the fixed $0.01 QR, its concept, and a feed of payments as they arrive, with the time of each one.

Between 2 and 3, the **jury console**: three buttons that replay canonical owner commands against the real backend.

Footer: collected this week, pending, and avoided no-shows.

Polling every 2 seconds; no SSE or long-lived processes. The demo must remain reachable until January 31, 2027, on a persistent database.

## 11. Environment variables

```
# Existing
DATABASE_URL=
PEY_API_KEY=                  # must be linked to a CoDi payment account
KAPSO_API_KEY=
DEMO_OWNER_PHONE=
GEMINI_API_KEY=
GEMINI_LLM_MODEL=

# New
PEY_WEBHOOK_SECRET=
PEY_BANK_ACCOUNT_ID=          # optional; omit to use the linked account
KAPSO_WEBHOOK_SECRET=
KAPSO_PHONE_NUMBER_ID=597907523413541
DEMO_RESET_TOKEN=
DEMO_AMOUNT_OVERRIDE_CENTS=1  # 1 cent = $0.01 MXN
CODI_EXPIRATION_SECONDS=360
REHEARSAL=0
NEXT_PUBLIC_APP_URL=          # HTTPS Vercel URL
```

Removed: `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`.

## 12. Non-functional requirements

- **Latency:** `SÍ` → CoDi notification < 5 s; payment → panel update < 2 s; payment → owner confirmation < 10 s.
- **Idempotency:** no double charges, no duplicate payments.
- **Logs:** structured JSON including the Pey `requestId`.
- **Build:** `npm run build` must pass.
- **Tests:** unit tests for services and guardrails; integration tests for repositories when `NEON_API_KEY` is available.
- **Deploy:** Vercel, persistent database, both webhooks pointed at the deployment URL.
- **Availability:** the public demo stays up, unchanged in substance, from delivery until results (§10.4–10.5).

## 13. Acceptance criteria

1. A complete text declaration creates a `DRAFT` commitment with the correct fields. Missing data is requested by the agent.
2. **Without an owner `SÍ`, no code path reaches `createPushCharge`** (covered by a test).
3. With `SÍ`, the payer receives a CoDi push for one cent.
4. When the payer approves, a `Payment` is recorded, the owner receives the confirmation with the folio in < 10 s, and the commitment becomes `CONFIRMED`.
5. `Cóbrale el resto a X` computes the balance in code and repeats the flow; on payment the commitment becomes `SETTLED`.
6. An expired charge or a payer without CoDi produces a QR or payment link for the owner to forward.
7. `¿Cómo voy esta semana?` returns correct totals.
8. An invalid webhook signature is rejected. A prompt-injection attempt cannot change the amount or phone (covered by a test).
9. **A visitor with any bank app can pay the public demo QR and watch the panel react**, with no invitation, login, or CoDi registration.
10. `POST /api/demo/reset` without the token is rejected; with the token it clears demo data.
11. All four delivery artifacts are complete and submitted before December 12 at 23:59.

## 14. Risks and open questions

- **Signature verification is implemented but not yet confirmed against a live delivery.** The December 4 capture proved the payload shape; the HMAC still has to match on a real request. Until it does, treat the webhook as unauthenticated.
- **The fixed demo QR is public.** Anyone can pay it, which is the point, but it also means the panel fills with strangers' payments. Accepted; the reset token exists for rehearsals.
- **Database persistence.** The public demo cannot point at an ephemeral Neon branch, and the reset endpoint must not be callable by visitors.
- **Kapso sandbox sessions expire.** Reactivate immediately before recording; a session dying mid-take kills the video.
- **The payer must be available at recording time**, with a CoDi-enabled phone and six minutes to approve.
- **Pey support latency.** Portal configuration issues (such as the missing CoDi linkage) are resolved by support; budget a day.
- **Gemini tool-calling reliability** and the 100 MXN budget.
- **Deadline.** Postulation December 10; delivery December 12. Target a working demo and a first complete delivery by December 10.

## 15. Delivery plan (December 4–12)

| Day | Focus |
| --- | --- |
| Fri Dec 4 | Spec/plan aligned, API key linked to CoDi, push and webhook verified, postulation filed |
| Sat Dec 5 | Data model, repositories, Kapso inbound/outbound |
| Sun Dec 6 | Pey client, charges and payments service, guardrails |
| Mon Dec 7 | Gemini agent, deterministic command layer |
| Tue Dec 8 | Pey webhook with a real payload, polling, notifications |
| Wed Dec 9 | Public demo, jury console, hardening |
| Thu Dec 10 | Legacy route removal, E2E with $0.01, **first complete delivery** |
| Fri Dec 11 | Video, testing instructions, declaration, rehearsal |
| Sat Dec 12 | Final submission |
