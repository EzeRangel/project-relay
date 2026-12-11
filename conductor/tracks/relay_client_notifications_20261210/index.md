# Track relay_client_notifications_20261210 Context

- [Specification](./spec.md)
- [Implementation Plan](./plan.md)
- [Metadata](./metadata.json)
- [Handoff](./handoff.md)

Sends the client a WhatsApp **payment confirmation** when a deposit or balance payment confirms or settles an appointment, and when an appointment is declared with no deposit.

The concept is a payment confirmation, not a general client notification: reminders and cancellations are a separate track.

Builds on [`relay_codi_payments_20261204`](../relay_codi_payments_20261204/index.md). Sandbox-only until Meta templates exist.
