# Implementation Plan: Relay — Client Notifications on WhatsApp

Reference: [spec.md](./spec.md)

Scope: the real WhatsApp flow only. No `/demo` UI or state changes, no new environment variables, no migration.

## Phase 1: Phone Helper and Client Notifier

- [ ] Task: Write failing unit tests in `lib/phone.test.ts` for `toMxInternational` (ten digits, `52…`, `521…`, too short, non-Mexican)
- [ ] Task: Implement `toMxInternational()` in `lib/phone.ts` and make its tests pass
- [ ] Task: Write failing unit tests for `ClientNotifier` in `lib/notifications/clientNotifier.test.ts` (three copies, destination, success, failure, invalid phone)
- [ ] Task: Implement `lib/notifications/clientNotifier.ts` with the `ClientNotifier` port, copy builder, send, result type, and `client.notify.*` logging
- [ ] Task: Verify the notifier never throws when the messenger rejects or returns an odd payload
- [ ] Task: Conductor - User Manual Verification 'Phase 1: Phone Helper and Client Notifier' (Protocol in workflow.md)

> The notifier has no database dependency: it receives a commitment and an optional paid amount, composes the text, and sends through an injected messenger.

## Phase 2: Payments That Confirm or Settle

- [ ] Task: Write failing integration tests in `lib/payments/service.test.ts` for a deposit that confirms, a balance that settles, a duplicate webhook, polling plus webhook, a second payment on an already-paid charge, and a QR payment with no commitment
- [ ] Task: Add the optional `notifyClient` dependency and the client-notification intent to `PaymentRecordResult` in `lib/payments/service.ts`
- [ ] Task: Send the client notice after commit and before the owner notice; append the warning line to the owner message when it fails
- [ ] Task: Add tests proving a failed client send does not change the payment, charge, or commitment and still notifies the owner with the warning
- [ ] Task: Conductor - User Manual Verification 'Phase 2: Payments That Confirm or Settle' (Protocol in workflow.md)

> Amounts come from `charge.amountCents`, not from the settled cents: in demo mode the transfer is `$0.01` while the client message must state the real deposit or balance.

## Phase 3: Declarations Without a Deposit

- [ ] Task: Write failing tests in `lib/agent/agent.test.ts` for a zero-deposit declaration that notifies the client and for a deposit declaration that does not
- [ ] Task: Write a failing test proving a failed notification adds the warning line to the owner's reply
- [ ] Task: Add `notifyClient` to `AgentToolsDeps` and `RelayAgentDeps`; call it from `AgentTools.declare` only when `depositAmountCents === 0`
- [ ] Task: Confirm the jury console (`createConsoleAgent`) receives no notifier and its declaration sends nothing
- [ ] Task: Conductor - User Manual Verification 'Phase 3: Declarations Without a Deposit' (Protocol in workflow.md)

> The declaration is already persisted when the notifier runs. A failed send never undoes the commitment.

## Phase 4: Wiring, Timeout, and Copy Corrections

- [ ] Task: Add a failing route/service test asserting the notifier is optional and absent configuration does not break service construction
- [ ] Task: Wire `ClientNotifier` into `app/api/pey/webhook/route.ts` with a dedicated `KapsoClient` at `timeoutMs: 5_000`
- [ ] Task: Wire `ClientNotifier` into `app/api/whatsapp/webhook/route.ts` for both `PaymentsService` and `RelayAgent`
- [ ] Task: Wire `ClientNotifier` into `lib/demo/factory.ts` (wiring only; no UI or `DemoState` change) so demo polling cannot record a real payment before the webhook and swallow the notice
- [ ] Task: Correct the "the sandbox only reaches the owner" sentence in `docs/delivery/instrucciones-de-prueba.md`
- [ ] Task: Run the full suite, `npx tsc --noEmit`, and `npm run build`; fix regressions
- [ ] Task: Conductor - User Manual Verification 'Phase 4: Wiring and Copy Corrections' (Protocol in workflow.md)

> `/demo` copy is intentionally not edited. If the user prefers, the single sentence in the demo note can be corrected in a later one-line change.

## Phase 5: Real End-to-End Verification

- [ ] Task: Confirm both sandbox sessions are active and send a "hola" from the client phone to reopen the 24-hour window
- [ ] Task: Run one real deposit flow: declare Ana with a $0.01-capable push, say `SÍ`, approve from the client phone, and confirm the client receives the deposit message while the owner receives the current confirmation
- [ ] Task: Run one real zero-deposit declaration to `6692727289` and confirm the client receives the appointment message
- [ ] Task: Exercise the failure path (client phone outside its session or window) and confirm the payment stands, `client.notify.failed` is logged, and the owner sees the warning
- [ ] Task: Deploy the change (owner action) and repeat the deposit flow against the production webhook
- [ ] Task: Conductor - User Manual Verification 'Phase 5: Real End-to-End Verification' (Protocol in workflow.md)

> Real pushes require the owner's explicit go-ahead. Every test push is a real $0.01 CoDi charge and is not refunded.

## Phase 6: Close-Out

- [ ] Task: Record the final message copy and the verified number format in this plan
- [ ] Task: Add the client-inbound and template limitations to `docs/PENDIENTES.md`
- [ ] Task: Conductor - User Manual Verification 'Phase 6: Close-Out' (Protocol in workflow.md)
