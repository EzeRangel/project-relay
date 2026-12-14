# Implementation Plan: Relay — Payment Confirmations to the Client

Reference: [spec.md](./spec.md)

Scope: the real WhatsApp flow only. No `/demo` UI or state changes beyond one factual sentence, no new environment variables, no migration.

## Phase 1: Phone Module and Client Notifier [checkpoint: 0e3781e]

- [x] Task: Write failing unit tests in `lib/phone.test.ts` for `toMxInternational` (ten digits, `52…`, legacy `521…`, too short, non-Mexican) [934c88f]
- [x] Task: Move `toTenDigitPhone` and its tests from `lib/agent/format.ts` / `lib/agent/format.test.ts` to `lib/phone.ts` / `lib/phone.test.ts`; update imports. No behavior change [934c88f]
- [x] Task: Implement `toMxInternational()` in `lib/phone.ts` and make its tests pass [934c88f]
- [x] Task: Write failing unit tests for `ClientNotifier` in `lib/notifications/clientNotifier.test.ts` (three copies, destination, success, failure, invalid phone, odd payload) [b922101]
- [x] Task: Implement `lib/notifications/clientNotifier.ts` with the `ClientNotifier` port, copy builder, send, result type, and `client.notify.*` logging [b922101]
- [x] Task: Verify the notifier never throws when the messenger rejects or returns an odd payload [b922101]
- [x] Task: Conductor - User Manual Verification 'Phase 1: Phone Module and Client Notifier' (Protocol in workflow.md)

> Implementation note (Dec 11): `KapsoError` gained an optional `code` (the WhatsApp error code, e.g. `131047`) parsed from the error body, so the notifier can log status/code without the raw body. Failures are `invalid_phone`, `timeout` or `send_failed` (+ `httpStatus`, `code`).

> The notifier has no database dependency: it receives a commitment and an optional paid amount, composes the text, and sends through an injected messenger. The copy is plain: no emoji, no markdown.

## Phase 2: Payments That Confirm or Settle [checkpoint: f52875e]

- [x] Task: Write failing integration tests in `lib/payments/service.test.ts` for a deposit that confirms, a balance that settles, a duplicate webhook, polling plus webhook, a second payment on an already-confirmed commitment, and a QR payment with no commitment [d6d90ba]
- [x] Task: Add the optional `notifyClient` dependency and the client-notification intent to `PaymentRecordResult` in `lib/payments/service.ts` [d6d90ba]
- [x] Task: Restructure `notify` to send the owner message first, the client confirmation second, and the warning third when the client send fails [d6d90ba]
- [x] Task: Add tests proving the owner message arrives before the client message, and that a failed client send does not change the payment, charge, or commitment [d6d90ba]
- [x] Task: Add a test proving the failure log records only status/code and never the raw provider body [d6d90ba]
- [x] Task: Conductor - User Manual Verification 'Phase 2: Payments That Confirm or Settle' (Protocol in workflow.md)

> Implementation note (Dec 11): `notifyClient` is a function dependency, like `notifyOwner` (`(input) => Promise<ClientNotifyResult>`); wiring passes `notifier.notify`. The intent is `clientConfirmation` on the `recorded` result. An injected notifier that throws is treated as `send_failed` and its error is not logged.

> Amounts come from `charge.amountCents`, not from the settled cents: in demo mode the transfer is `$0.01` while the client message must state the real deposit or balance.

## Phase 3: Declarations Without a Deposit [checkpoint: 85fce4d]

- [x] Task: Write failing tests in `lib/agent/agent.test.ts` for a zero-deposit declaration that registers a client notice and for a deposit declaration that does not [ec143f8]
- [x] Task: Write a failing test proving a failed notification sends the warning after the owner reply [ec143f8]
- [x] Task: Add a test proving a missing or invalid phone is rejected with `El celular de la clienta debe tener 10 dígitos. ¿Me lo pasas?` and persists nothing [ec143f8]
- [x] Task: Change the owner's zero-deposit reply from `La cita queda confirmada.` to `La cita queda apartada.` and update its test [ec143f8]
- [x] Task: Add optional `onClientNotice` hooks to `OwnerAgent.respond`, thread them through `RelayAgent` and `ToolContext`, and have `AgentTools.declare` register the notice only when `depositAmountCents === 0` [ec143f8]
- [x] Task: In `WhatsAppService`, send the owner reply, then run the registered notices, then send the warning if a notice fails [ec143f8]
- [x] Task: Confirm the jury console (`createConsoleAgent`) receives no hooks and its declaration sends nothing [ec143f8]
- [x] Task: Conductor - User Manual Verification 'Phase 3: Declarations Without a Deposit' (Protocol in workflow.md)

> Implementation note (Dec 11): `OwnerAgent.respond(input, hooks?)`; `WhatsAppService` passes hooks only when `notifyClient` is configured. `declare` re-validates the phone itself (both paths), and the model's `client_phone` is optional so a missing phone gets the 10-digit question. If the owner reply fails, registered notices are dropped and `client.notify.skipped` is logged (the risk in spec §12). Two `declare` calls in one turn produce two commitments and two notices; covered by a test, not solved.

> The declaration is already persisted when the notice runs. The owner's reply is already sent, so a slow or failed client send never delays it. A failed send never undoes the commitment.

## Phase 4: Wiring, Timeout, and Copy Corrections [checkpoint: 6d1ae31]

- [x] Task: Add a failing route/service test asserting the notifier is optional and absent configuration does not break service construction [883b7f1]
- [x] Task: Build a dedicated `ClientNotifier` with a `KapsoClient` at `timeoutMs: 5_000` and wire it into `app/api/pey/webhook/route.ts` [883b7f1]
- [x] Task: Wire the notifier into `app/api/whatsapp/webhook/route.ts` for both `PaymentsService` and `WhatsAppService` [883b7f1]
- [x] Task: Wire the notifier into `lib/demo/factory.ts` (wiring only; no UI or `DemoState` change) so demo polling cannot record a real payment before the webhook and swallow the notice [883b7f1]
- [x] Task: Decide and record the manual harness `scripts/verify-phase5.test.ts`: wire the notifier or leave an explicit comment that it never messages a client [883b7f1]
- [x] Task: Correct `components/demo/live-panel.tsx:249-251` and `docs/delivery/instrucciones-de-prueba.md:32`, which still say the sandbox can only reach the owner [1ba7f1e]
- [x] Task: Run the full suite, `npx tsc --noEmit`, and `npm run build`; fix regressions [883b7f1]
- [x] Task: Conductor - User Manual Verification 'Phase 4: Wiring and Copy Corrections' (Protocol in workflow.md)

> Implementation note (Dec 11): one builder, `lib/notifications/kapsoClientNotifier.ts` (`createKapsoClientNotifier(env)`), returns a notifier on a dedicated `KapsoClient` with `timeoutMs: 5_000`, or null without Kapso config; the three entry points pass `notifier?.notify`. Harness decision: `scripts/verify-phase5.test.ts` **is wired**, because it records real payments by polling and would otherwise swallow the webhook's client notice; a comment warns that running it may message a real client. `test/e2e/rehearsal.test.ts` now asserts owner → client order, the `52…` destination, the real amounts and no re-notify on duplicates (dates matched loosely: "el jueves" depends on the clock).

> The `/demo` page is a hackathon artifact, not a product feature. The only edit is the one sentence that this track makes false; no other demo copy or state changes.

## Phase 5: Real End-to-End Verification

- [ ] Task: Pre-flight (confirmed Dec 11: Kapso delivers to both phones). Confirm both sessions are active and send a "hola" from the client phone to reopen the 24-hour window
- [ ] Task: Run one real deposit flow: declare Ana with a $0.01-capable push, say `SÍ`, approve from the client phone, and confirm the client receives the deposit message while the owner receives the current confirmation
- [ ] Task: Run one real zero-deposit declaration to `6692727289` and confirm the order: owner reply first, client message second
- [ ] Task: Exercise the failure path (client phone outside its session or window) and confirm the payment stands, `client.notify.failed` is logged with status/code only, and the owner sees the separate warning
- [ ] Task: Deploy the change (owner action) and repeat the deposit flow against the production webhook
- [ ] Task: Conductor - User Manual Verification 'Phase 5: Real End-to-End Verification' (Protocol in workflow.md)

> Real pushes require the owner's explicit go-ahead. Every test push is a real $0.01 CoDi charge and is not refunded.

## Phase 6: Close-Out

- [x] Task: Record the final message copy and the verified number format in this plan [e491e83]
- [x] Task: Add the client-inbound, template, partial-payment, and reminder/cancellation limitations to `docs/PENDIENTES.md` (the at-most-once delivery limitation is already recorded as item 7) [e491e83]
- [x] Task: Note the deferred `product-guidelines.md` copy formatting and the stale `AGENTS.md` framing for a later docs pass [e491e83]
- [x] Task: Conductor - User Manual Verification 'Phase 6: Close-Out' (Protocol in workflow.md) [e491e83] — cierre solicitado por el usuario (2026-12-14)

## Copy final y formato del número (cerrado 2026-12-14)

**Formato del destino.** El teléfono se guarda nacional (diez dígitos) y el `52` se compone solo en el límite de Kapso. `toMxInternational` acepta diez dígitos, `52…` y el legado `521…` (le quita el `1` extra); cualquier otra forma devuelve `null`. `+52 669 272 7289` → `526692727289`. Verificado en `lib/phone.test.ts` y en el envío real que muestra el video de entrega (spec §10).

**Copy (compuesto en código, nunca por el modelo).**

- Apartado sin anticipo:
  `Hola {nombre}: tu cita de {servicio} quedó apartada para {cuándo}. Te esperamos.`
- Anticipo recibido:
  `Hola {nombre}: recibimos tu anticipo de {monto}. Tu cita de {servicio} quedó apartada para {cuándo}. Te esperamos.`
- Saldo liquidado:
  `Hola {nombre}: recibimos tu pago de {monto}. Tu cita de {servicio} del {cuándo} quedó liquidada. Gracias.`
- Aviso al negocio si falla el envío:
  `No pude avisarle a {nombre} por WhatsApp.` / `No tengo un teléfono válido de {nombre}, no pude avisarle.`
- Respuesta del negocio sin anticipo:
  `Anoté: {resumen}.` + salto de línea + `La cita queda apartada.`
- Teléfono inválido:
  `El celular de la clienta debe tener 10 dígitos. ¿Me lo pasas?`

`{monto}` usa `formatPesos` (`$150.00`); `{cuándo}` usa `formatWhen` (`jue 10 dic, 5:00 pm`). Sin emoji ni markdown.
