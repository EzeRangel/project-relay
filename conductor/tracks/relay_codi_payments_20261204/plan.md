# Implementation Plan: Relay — Commitments and CoDi Deposits over WhatsApp

Reference: [spec.md](./spec.md)

## Phase 0: Build Green and Deployment Baseline [checkpoint: a2202f7]

- [x] Task: Fix the type error in `services/conversation/ConversationEngine.ts:310` (the `nextState !== 'HUMAN'` check is unreachable; remove it) [898af54]
- [x] Task: Run `npm run build` and the full test suite (37/37 passing) [78bfea9]
- [x] Task: Create `.env.example` documenting every variable from the spec (no secret values) [bda5953]
- [x] Task: Deploy the current skeleton to Vercel and confirm the production build passes [78bfea9] (https://project-relay-omega.vercel.app)
- [x] Task: Conductor - User Manual Verification 'Phase 0: Build Green and Deployment Baseline' (Protocol in workflow.md) [a2202f7]

> Note: creating the Pey webhook was moved to Phase 5 because it needs the
> `/api/pey/webhook` route to exist.

## Phase 1: Data Model and Repositories

- [x] Task: Write failing integration tests for `DrizzleCommitmentRepository` [b408ac3]
- [x] Task: Add `commitments`, `charge_drafts`, `charges`, `payments`, and `webhook_events` tables to `db/schema.ts` [b408ac3]
- [x] Task: Generate and apply migration `0009_*` [b408ac3]
- [x] Task: Define `ICommitmentRepository`, `IChargeDraftRepository`, `IChargeRepository`, `IPaymentRepository`, and `IWebhookEventRepository` [b408ac3]
- [x] Task: Implement `DrizzleCommitmentRepository` and pass its tests [b408ac3]
- [x] Task: Write failing integration tests for the charge draft, charge, and payment repositories [b408ac3]
- [x] Task: Implement `DrizzleChargeDraftRepository` and `DrizzleChargeRepository` [b408ac3]
- [x] Task: Implement `DrizzlePaymentRepository` with idempotent `createIfAbsent(transactionId, ...)` [b408ac3]
- [x] Task: Implement `DrizzleWebhookEventRepository` with idempotent `createIfAbsent(webhookId, ...)` [b408ac3]
- [x] Task: Verify repository tests pass against ephemeral Neon branches [b408ac3]
- [ ] Task: Conductor - User Manual Verification 'Phase 1: Data Model and Repositories' (Protocol in workflow.md)

> `numRef` is sent as `0` (Pey's default). Charges are reconciled by
> `transactionId`, so a sequence would add state with no consumer.

## Phase 2: Kapso Messaging (Owner Only) [checkpoint: 18d8436]

- [x] Task: Write failing unit tests for the Kapso client and inbound payload parser
- [x] Task: Implement `lib/kapso/client.ts` with `sendText()` and `lib/kapso/webhook.ts` with `parseKapsoWebhook()`
- [x] Task: Implement `POST /api/whatsapp/webhook` with signature verification, `DEMO_OWNER_PHONE` allowlist, and message-ID deduplication
- [x] Task: Persist the owner conversation and messages using the existing `conversations`/`messages` tables
- [x] Task: Add structured logging for inbound/outbound messages (no phone numbers in plain logs)
- [x] Task: Activate the Kapso sandbox session with `DEMO_OWNER_PHONE` and verify a text round-trip [96d6e11]
  - Outbound confirmed on Dec 4 (HTTP 200, `wamid` returned). Inbound confirmed on Dec 4: the owner's "Hola" arrived through the Vercel webhook, was persisted, and the reply carries a `wamid`.
- [x] Task: Repoint the Kapso webhook to the Vercel URL and store `KAPSO_WEBHOOK_SECRET` [96d6e11]
  - Secret stored in `.env.local` and in Vercel (a signed probe returns 200). The webhook is active and points to `https://project-relay-omega.vercel.app/api/whatsapp/webhook`.
- [x] Task: Conductor - User Manual Verification 'Phase 2: Kapso Messaging' (Protocol in workflow.md) [18d8436]

## Phase 3: Pey Client and Charges Service [checkpoint: a161c6d]

- [x] Task: Verify the Pey push path with a real $0.01 charge to the owner's phone (manual, 2026-12-04; the `PAID` path was confirmed in the Phase 3 verification)
- [x] Task: Install `zod` and write failing tests for the Pey client with a mocked `fetch` [6d526e0]
- [x] Task: Implement `lib/pey/client.ts` with `createPushCharge`, `createQr`, `createPaymentLink`, and `getTransaction` [acc73ef]
- [x] Task: Add Bearer auth, 429/503 backoff, `requestId` logging, and the `REHEARSAL` fake [acc73ef]
  - POSTs retry only on an explicit 429/503, never after a network error: the push may already be on the payer's phone.
- [x] Task: Write failing unit tests for `draftCharge`, `confirmDraft`, and `executeCharge` [91cd83a]
- [x] Task: Implement `lib/charges/service.ts` with deterministic amount calculation, the two-amount rule (`amount_cents` vs `charged_amount_cents`), and status transitions [29b4027]
- [x] Task: Enforce the `SÍ` guardrail: `confirmDraft` only accepts an owner message matching the regex after the draft exists [29b4027]
  - The spec's `\b` never matches `sí` in JavaScript (`í` is not a word character); a Unicode-aware lookahead keeps the intent.
- [x] Task: Add the `SELECT … FOR UPDATE` transaction in `executeCharge` to prevent double charges [29b4027]
  - Mutation-checked: without the lock, the concurrent test sends two pushes.
- [x] Task: Add a test proving no path reaches `createPushCharge` without a `CONFIRMED` draft [91cd83a]
- [x] Task: Conductor - User Manual Verification 'Phase 3: Pey Client and Charges Service' (Protocol in workflow.md) [a161c6d]
  - Real $0.01 push through `ChargesService`, approved by the owner; `GET /transaction/{id}` returned `PAID` 39 s later. `codiId` is not purely numeric, and Pey strips accents from the concept.

## Phase 4: Gemini Agent and Tools [checkpoint: 274e315]

- [x] Task: Write failing unit tests for the agent with a fake LLM client [b7aee3d]
- [x] Task: Implement `lib/agent/llm.ts` (Gemini function-calling client behind an interface) [d903271]
- [x] Task: Implement `lib/agent/tools.ts` with `declare_commitment`, `draft_charge`, `execute_charge`, `charge_fallback`, `cancel_commitment`, `weekly_summary`, and `payment_status` [d903271]
  - `charge_fallback` creates a Pey payment link; a QR cannot be forwarded as WhatsApp text and comes with the demo in Phase 6.
- [x] Task: Implement the Spanish (Mexican) system prompt and the tool-calling loop [d903271]
  - One model round: the tool's reply is sent verbatim, and the model's own text is used only when it asks for missing data.
- [x] Task: Implement the deterministic command layer for the five demo commands, ahead of the model [d903271]
- [x] Task: Ensure the LLM never receives the ability to set amounts or phone numbers at execution time [d903271]
- [x] Task: Add prompt-injection tests (non-owner sender, malicious owner text) [b7aee3d]
- [x] Task: Log Gemini token usage to stay within the ~100 MXN budget [d903271]
- [x] Task: Conductor - User Manual Verification 'Phase 4: Gemini Agent and Tools' (Protocol in workflow.md) [274e315]
  - Verified in production over WhatsApp. Known gap for Phase 5: `payment_status` says "pendiente" after a payment because nothing records payments yet.

## Phase 5: Pey Webhook, Polling, and Notifications [checkpoint: e76bde1]

> The payload capture below was pulled forward to December 4 to de-risk the
> unverified `PAID` path before any service depends on it.

- [x] Task: Write failing tests for signature verification and payment deduplication [37933a1]
- [x] Task: Implement `POST /api/pey/webhook` reading the raw body before parsing, persisting allowlisted fields only [6a98944]
- [x] Task: Create the Pey webhook in `portal.pey.mx/developers` pointing at the Vercel URL and store `PEY_WEBHOOK_SECRET`
  - Already active: the capture route received a real `codi.pn.payment_received` and the signature verified against the configured secret.
- [x] Task: Capture one real approved $0.01 payment; save the payload and headers as a test fixture [37933a1]
  - `test/fixtures/pey/codi.pn.payment_received.json`, with `metadata.clabe` and `trackingKey` redacted.
- [x] Task: On `codi.pn.payment_received`, record the `Payment`, mark the charge `PAID`, advance the commitment, and notify the owner via Kapso [8e92b2c]
- [x] Task: Implement `refreshPendingPayments()` using `GET /transaction/{id}` and expiry handling [8e92b2c]
- [x] Task: Add tests for duplicate webhook delivery and out-of-order events [37933a1]
- [x] Task: Conductor - User Manual Verification 'Phase 5: Pey Webhook and Polling' (Protocol in workflow.md) [e76bde1]
  - `VERIFY_PHASE5=1` against real Pey and `dev` healed both stuck charges: `{"checked":2,"recorded":2,"expired":0}`, commitments 1 and 2 `confirmed` with `paid_amount_cents = 15000`.

## Phase 6: Public Demo, Jury Mode, and Hardening [checkpoint: 7115d68]

- [x] Task: Write failing tests for demo QR reuse, multiple payments against one charge, and the reset token [d421188]
- [x] Task: Implement `GET /api/demo/qr` returning a fixed $0.01 QR with `expiration: 0`, created once and reused [5e3d0cb]
- [x] Task: Implement `POST /api/demo/command` running the three canonical owner commands, rate limited [191f339]
- [x] Task: Implement `GET /api/demo/state` returning commitments, the conversation, the charge timeline, and the payment feed [a5928e4]
  - Calls `refreshPendingPayments()` with a 10-second cache, and only when a charge is `PENDING`.
- [x] Task: Implement `POST /api/demo/reset` behind `DEMO_RESET_TOKEN` [5e2bffc]
- [x] Task: Build the `/demo` page with the three zones, the jury console, and 2-second polling [14a44c0]
- [x] Task: Add the live payment feed with timestamps and the paid animation [14a44c0]
- [x] Task: Add the honest note explaining why the WhatsApp sandbox reaches a single phone [14a44c0]
- [x] Task: Conductor - User Manual Verification 'Phase 6: Public Demo and Jury Mode' (Protocol in workflow.md) [7115d68]
  - Verified locally against Neon dev. Console works; its UX polish is deferred at the user's request. Paying the demo QR end to end waits for the Phase 7 deploy.

## Phase 7: Legacy Route Removal and End-to-End [checkpoint: 1cd130b]

- [x] Task: Remove the old `/api/webhook` route and its test [18f56f7]
- [x] Task: Run the full test suite and `npm run build`; fix any regressions [18f56f7]
  - 303 passed, 6 skipped; `tsc` and `next build` green. Nothing to fix: the lint errors are the pre-existing `db: any`.
- [x] Task: Execute an end-to-end rehearsal with `REHEARSAL=1` [2e7ef75]
  - Automated in `test/e2e/rehearsal.test.ts` through the real route handlers on an ephemeral branch; Pey, Kapso and Gemini are never called.
- [x] Task: Execute one real end-to-end flow: push, approval, webhook, owner notification [33e6028]
  - Run by the user on the Vercel deployment after merging PR #13 to `main`, with `REHEARSAL=0` and `DEMO_AMOUNT_OVERRIDE_CENTS=1`.
- [x] Task: Configure all Vercel environment variables on a persistent database and repoint both webhooks [33e6028]
  - Decision (Dec 7, user): the demo stays on Neon `dev` (`br-rough-snow-at373e14`) through the hackathon; `production` is empty and waits for a real beta. The user manages Vercel env vars. `feat/pivot-producto` deploys only after a merge to `main`.
- [x] Task: Conductor - User Manual Verification 'Phase 7: End-to-End' (Protocol in workflow.md) [1cd130b]

## Phase 8: Delivery

- [x] Task: Postulate the project in `pey.build` (name, description, members) — **hard deadline December 10 at 23:59** (done by the user, 2026-12-10)
- [x] Task: Write the testing instructions (≤ 1000 words, Spanish) — draft in `docs/delivery/instrucciones-de-prueba.md`
- [x] Task: Write the declaration of prior work (Relay v0.1 vs. hackathon build) — draft in `docs/delivery/declaracion-trabajo-previo.md`
- [x] Task: Write the 3-minute video script and record it, showing a real CoDi charge and the project reacting
- [x] Task: Submit a first complete delivery on December 10 and edit it until December 12
- [x] Task: Confirm the public demo is reachable without an invitation and stays up until January 31, 2027
- [x] Task: Conductor - User Manual Verification 'Phase 8: Delivery' (Protocol in workflow.md)
