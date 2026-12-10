# Track relay_client_notifications_20261210 Context

- [Specification](./spec.md)
- [Implementation Plan](./plan.md)
- [Metadata](./metadata.json)
- [Handoff](./handoff.md)

Closes the client half of Relay's payment loop: a WhatsApp message to the client when a deposit or balance payment confirms or settles an appointment, and when an appointment is declared with no deposit.

Builds on [`relay_codi_payments_20261204`](../relay_codi_payments_20261204/index.md).
