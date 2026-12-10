# Handoff: Client notifications on WhatsApp

Created December 10, 2026. The track is documented but **not started**. Read `spec.md`, then `plan.md`, then the v0.2 track in `../relay_codi_payments_20261204/` for the payment architecture. Follow `conductor/workflow.md`: TDD, one commit per task, a git note per task, the short SHA recorded in `plan.md`, and a checkpoint only after the user confirms the manual verification.

## Where things stand

- Code is unchanged by this track. The last relevant commit is `1a46a5a` (December 10 end-to-end follow-ups).
- The v0.2 loop notifies only the owner. `PaymentsService` already knows exactly when a commitment becomes `confirmed` or `settled`.
- The client test phone is `+52 669 272 7289` (`526692727289`), already registered in Kapso with an active sandbox session.
- The user decided: real WhatsApp flow only; no `/demo` feature work; notify on zero-deposit declarations too; no presenter charge button.

## Code map for this track

| Path | Role |
| --- | --- |
| `lib/phone.ts` | Add `toMxInternational`; keep `lastTenDigits` and `toWhatsAppRecipient` unchanged. |
| `lib/notifications/clientNotifier.ts` | New module: copy, destination, send, result, logging. No DB. |
| `lib/payments/service.ts` | Add `notifyClient`, compute the intent only on a status change, send after commit, warn the owner on failure. |
| `lib/agent/tools.ts` | `AgentTools.declare` notifies when `depositAmountCents === 0`. |
| `lib/agent/agent.ts` | Pass the notifier through `RelayAgentDeps`. |
| `app/api/pey/webhook/route.ts` | Wire the notifier with a 5 s Kapso timeout. |
| `app/api/whatsapp/webhook/route.ts` | Wire the notifier into `PaymentsService` and `RelayAgent`. |
| `lib/demo/factory.ts` | Wiring only: the demo's polling can record a real push payment before the webhook. No UI change. |
| `lib/demo/console.ts` | Must stay without a notifier; the jury console cannot message a real client. |

## Traps

- Amounts in the client copy come from `charge.amountCents`, not from the settled cents (`$0.01` in demo mode).
- A deposit charge that is paid twice must not notify twice; the existing `payments.transaction_id` and `created` flag already guarantee this.
- Demo QR charges have `commitmentId: null` and never notify.
- The sandbox has no templates: a client phone outside the 24-hour window fails with `131047`, which must be logged, not thrown.
- The destination must preserve `52…` vs `521…`; compare phones by the last ten digits elsewhere, never by the full string.
- The `/demo` page still says the sandbox reaches only the owner. The testing instructions are corrected in Phase 4; the demo copy is deliberately frozen.

## Inputs needed from the user

1. A "hola" from the client phone to the sandbox number before the real test or recording.
2. Explicit approval for each real $0.01 CoDi push.
3. The push/deploy to Vercel so the webhook and agent run the new code.
4. Confirmation of the exact format Kapso registered for the client phone (`52…` or `521…`) after the first real send.
