# Implementation Plan: Relay × CoDi — Deposits and Payments over WhatsApp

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

- [ ] Task: Write failing integration tests for `DrizzleCommitmentRepository`
- [ ] Task: Add `commitments`, `charge_drafts`, `charges`, and `webhook_events` tables to `db/schema.ts`
- [ ] Task: Generate and apply migration `0009_*`
- [ ] Task: Define `ICommitmentRepository`, `IChargeDraftRepository`, `IChargeRepository`, and `IWebhookEventRepository`
- [ ] Task: Implement `DrizzleCommitmentRepository` and pass its tests
- [ ] Task: Write failing integration tests for the charge draft and charge repositories
- [ ] Task: Implement `DrizzleChargeDraftRepository` and `DrizzleChargeRepository`
- [ ] Task: Implement `DrizzleWebhookEventRepository` with idempotent `createIfAbsent(webhookId, ...)`
- [ ] Task: Add a Postgres sequence for `numRef` (7 digits) and a helper to read it
- [ ] Task: Verify repository tests pass against ephemeral Neon branches (requires `NEON_API_KEY`)
- [ ] Task: Conductor - User Manual Verification 'Phase 1: Data Model and Repositories' (Protocol in workflow.md)

## Phase 2: Kapso Messaging (Owner Only)

- [ ] Task: Write failing unit tests for the Kapso client and inbound payload parser
- [ ] Task: Implement `lib/kapso/client.ts` with `sendText()` and `parseInboundMessage()` using the Kapso HTTP API
- [ ] Task: Implement `POST /api/whatsapp/webhook` with signature verification, `DEMO_OWNER_PHONE` allowlist, and message-ID deduplication
- [ ] Task: Persist the owner conversation and messages using the existing `conversations`/`messages` tables
- [ ] Task: Add structured logging for inbound/outbound messages (no phone numbers in plain logs)
- [ ] Task: Activate the Kapso sandbox session with `DEMO_OWNER_PHONE` and verify a text round-trip
- [ ] Task: Repoint the Kapso webhook to the Vercel URL and store `KAPSO_WEBHOOK_SECRET`
- [ ] Task: Conductor - User Manual Verification 'Phase 2: Kapso Messaging' (Protocol in workflow.md)

## Phase 3: Pey Client and Charges Service

- [ ] Task: Install `zod` and write failing tests for the Pey client with a mocked `fetch`
- [ ] Task: Implement `lib/pey/client.ts` with `createPushCharge`, `createQr`, `createPaymentLink`, and `getTransaction`
- [ ] Task: Add Bearer auth, 429/503 backoff, `requestId` logging, and the `REHEARSAL` fake
- [ ] Task: Write failing unit tests for `draftCharge`, `confirmDraft`, and `executeCharge`
- [ ] Task: Implement `lib/charges/service.ts` with deterministic amount calculation and status transitions
- [ ] Task: Enforce the `SÍ` guardrail: `confirmDraft` only accepts an owner message matching the regex after the draft exists
- [ ] Task: Add the `SELECT … FOR UPDATE` transaction in `executeCharge` to prevent double charges
- [ ] Task: Add a test proving no path reaches `createPushCharge` without a `CONFIRMED` draft
- [ ] Task: Conductor - User Manual Verification 'Phase 3: Pey Client and Charges Service' (Protocol in workflow.md)

## Phase 4: Gemini Agent and Tools

- [ ] Task: Write failing unit tests for the agent with a fake LLM client
- [ ] Task: Implement `lib/agent/llm.ts` (Gemini function-calling client behind an interface)
- [ ] Task: Implement `lib/agent/tools.ts` with `declare_commitment`, `draft_charge`, `execute_charge`, `charge_fallback`, `cancel_commitment`, `weekly_summary`, and `payment_status`
- [ ] Task: Implement the Spanish (Mexican) system prompt and the tool-calling loop
- [ ] Task: Ensure the LLM never receives the ability to set amounts or phone numbers at execution time
- [ ] Task: Add prompt-injection tests (non-owner sender, malicious owner text)
- [ ] Task: Log Gemini token usage to stay within the ~100 MXN budget
- [ ] Task: Conductor - User Manual Verification 'Phase 4: Gemini Agent and Tools' (Protocol in workflow.md)

## Phase 5: Pey Webhook, Polling, and Notifications

- [ ] Task: Write failing tests for signature verification and webhook deduplication
- [ ] Task: Implement `POST /api/pey/webhook` reading the raw body before parsing
- [ ] Task: Create the Pey webhook in `portal.pey.mx/developers` with `https://project-relay-omega.vercel.app/api/pey/webhook` and store `PEY_WEBHOOK_SECRET`
- [ ] Task: On `codi.pn.payment_received`, mark the charge `PAID`, advance the commitment, and notify the owner via Kapso
- [ ] Task: Implement `refreshPendingPayments()` using `GET /transaction/{id}` and expiry handling
- [ ] Task: Call `refreshPendingPayments()` from `/api/demo/state` and `payment_status`
- [ ] Task: Add tests for duplicate webhook delivery and out-of-order events
- [ ] Task: Conductor - User Manual Verification 'Phase 5: Pey Webhook and Polling' (Protocol in workflow.md)

## Phase 6: Reminders, Panel, and Demo Controls

- [ ] Task: Write failing tests for reminder scheduling and deduplication
- [ ] Task: Implement QStash scheduling and `POST /api/jobs/reminder` with signing-key verification
- [ ] Task: On sandbox, record the reminder for the panel instead of sending it to the client
- [ ] Task: Implement `GET /api/demo/state`, `POST /api/demo/reset`, and `POST /api/demo/fire-reminder`
- [ ] Task: Build the `/demo` page with the three columns, payment bars, and 2-second polling
- [ ] Task: Add the 6-minute expiration countdown and the paid animation
- [ ] Task: Conductor - User Manual Verification 'Phase 6: Reminders and Demo Panel' (Protocol in workflow.md)

## Phase 7: Legacy Cleanup, E2E, and Delivery

- [ ] Task: Remove `services/conversation/*`, the old `/api/webhook` route, and their tests now that the new flow works
- [ ] Task: Remove unused appointment-booking code, keeping only repositories still used by the new flow
- [ ] Task: Run the full test suite and `npm run build`; fix any regressions
- [ ] Task: Execute an end-to-end rehearsal with `REHEARSAL=1`
- [ ] Task: Execute one real end-to-end flow with a $0.01 MXN CoDi charge
- [ ] Task: Configure all Vercel environment variables and repoint both webhooks
- [ ] Task: Write the demo script and record a backup video
- [ ] Task: Conductor - User Manual Verification 'Phase 7: Delivery' (Protocol in workflow.md)
