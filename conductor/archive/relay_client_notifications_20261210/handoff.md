# Handoff: Payment confirmations to the client

Created December 10, 2026. Revised December 11, 2026 after the design review. **Archived December 14, 2026:** Phases 1–4 are implemented and checkpointed (last checkpoint `6d1ae31`); Phase 5 (real end-to-end verification) is evidenced by the delivery video and `docs/delivery/instrucciones-de-prueba.md`; Phase 6 (close-out) was completed on December 14, with the final copy and number format in `plan.md` and the remaining limitations in `docs/PENDIENTES.md`. Post-review fixes landed December 11: `client_phone` optional in the model schema, at-most-once delivery documented, dropped notices logged, and notices revalidated at the end of the turn. Read `spec.md`, then `plan.md`, then the v0.2 track in `../relay_codi_payments_20261204/` for the payment architecture. Follow `conductor/workflow.md`: TDD, one commit per task, a git note per task, the short SHA recorded in `plan.md`, and a checkpoint only after the user confirms the manual verification.

## Decisions closed December 11, 2026

- The capability is a **payment confirmation**, not a general client notification. Reminders and cancellations are a separate track.
- **Owner first, client second.** A failed client send produces a **separate** owner warning. Do not append it to the owner's confirmation.
- `client_phone` stays national (ten digits). `52` is composed at the Kapso boundary; legacy `521` is normalized. Nothing is persisted with a country code.
- Copy is plain: no emoji, no markdown, "apartada", no total. This is a deferred exception to `conductor/product-guidelines.md`. The owner's zero-deposit reply also changes "confirmada" → "apartada".
- A declaration without a valid phone is rejected; there is no phone-less commitment.
- Logs carry `phoneTag` and the error status/code only. Never the raw provider body.
- Partial payments are documented as not modeled; the confirmation states the charge's business amount.
- `AGENTS.md` cleanup (it still calls `appointments` central) is a separate docs pass.

## Where things stand

- The code map below is implemented. `PaymentsService` notifies the client when a commitment becomes `confirmed` or `settled`; a zero-deposit declaration notifies after the owner's reply. See `plan.md` for the per-task SHAs.
- Delivery is at-most-once (spec §8); the outbox fix is item 7 in `docs/PENDIENTES.md`.
- The client test phone is `+52 555 010 1234` (`525550101234`).
- The user decided: real WhatsApp flow only; no `/demo` feature work; notify on zero-deposit declarations too; no presenter charge button.

## Code map for this track

| Path | Role |
| --- | --- |
| `lib/phone.ts` | Move `toTenDigitPhone` here; add `toMxInternational`. Keep `lastTenDigits`, `samePhone`, `toWhatsAppRecipient`. |
| `lib/notifications/clientNotifier.ts` | New module: copy, destination, send, result, logging. No DB. |
| `lib/payments/service.ts` | Add `notifyClient`; compute the intent only on a status change; send owner, then client, then warning. |
| `lib/agent/tools.ts` | `AgentTools.declare` **registers** a client notice when `depositAmountCents === 0`; it does not send inside the tool. |
| `lib/agent/agent.ts` | Thread `onClientNotice` hooks through `ToolContext`. |
| `services/WhatsAppService.ts` | Send the owner reply first, then run the notice, then the warning if it fails. |
| `app/api/pey/webhook/route.ts` | Wire the notifier with a 5 s Kapso timeout. |
| `app/api/whatsapp/webhook/route.ts` | Wire the notifier into `PaymentsService` and `WhatsAppService`. |
| `lib/demo/factory.ts` | Wiring only: the demo's polling can record a real push payment before the webhook. No UI change. |
| `lib/demo/console.ts` | Must stay without hooks or notifier; the jury console cannot message a real client. |
| `components/demo/live-panel.tsx` | The sentence that said the sandbox reaches only the owner is corrected. |

## Traps

- Amounts in the client copy come from `charge.amountCents`, not from the settled cents (`$0.01` in demo mode).
- A deposit charge that is paid twice must not notify twice; the existing `payments.transaction_id` and `created` flag already guarantee this.
- Demo QR charges have `commitmentId: null` and never notify.
- The sandbox has no templates: a client phone outside the 24-hour window fails with `131047`, which must be logged, not thrown.
- The declaration notice must run **after** the owner's reply. Sending it inside `declare` would invert the agreed order.
- Do not log the raw Kapso error body: it may contain the phone.
- The `/demo` live panel is a hackathon artifact, not a product feature. The only edit is the sentence this track makes false.

## Pre-flight (confirmed)

Confirmed December 11, 2026: the owner's phone and the client's test phone both have active sandbox sessions and Kapso delivers to both. The v0.2 "one recipient" note is obsolete. Sessions still expire; reactivate both before a test or recording.

## Inputs needed from the user

1. A "hola" from the client phone to the sandbox number before the real test or recording.
2. Explicit approval for each real $0.01 CoDi push.
3. The push/deploy to Vercel so the webhook and agent run the new code.
4. Confirmation of the exact format Kapso registered for the client phone after the first real send.
