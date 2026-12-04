# ADR 0002: A Charge Is a Payment Request, Not a Payment

**Status:** Accepted

## Context

The original spec modeled `charges` as if one charge were one transaction: a `pey_transaction_id`, a `date_paid`, and a single `PAID` status.

Pey's CoDi API does not work that way. A QR is a *standing* request: it can be paid more than once until it expires, and with `expiration: 0` it never expires. A push notification is a one-shot request, but it can also be re-sent. The public demo needs a single QR that many visitors pay, so one charge will legitimately accumulate many payments.

Modeling payments onto the charge row would silently lose data: the second payer would overwrite the first `transactionId`, and `date_paid` would keep moving.

## Decision

Split the request from the settlement.

- A **Charge** is a request to pay: method (`CODI_PN`, `CODI_QR`, `LINK`), `amount_cents` (what the client owes), `charged_amount_cents` (what was actually sent to Pey), and a status derived from its payments.
- A **Payment** is a settled transfer: Pey's `transactionId`, the paid amount, `datePaid`, and whether it arrived by webhook or by polling.

A charge may have zero, one, or many payments. Commitment balances advance per **payment**, never per charge: sending a push does not move money, receiving one does.

The two amounts exist because demo mode charges one cent for a commitment worth hundreds of pesos. `amount_cents` is the business truth and never changes; `charged_amount_cents` is what Pey saw. Collapsing them would either falsify the balance or misreport what was charged.

## Consequences

**Positive:**
- A reusable QR is representable, which is what makes the public demo possible.
- The charge timeline stays honest: requested, sent, paid, by whom.
- Webhook deduplication is per `transactionId`, so repeated deliveries are idempotent.
- Demo charges can exist without a commitment (`commitment_id` nullable) and never touch a balance.

**Negative:**
- Two tables instead of one, and `paid_amount_cents` on the commitment becomes a cache that must be recomputed from payments.
- For push and link charges the split looks redundant, since they produce at most one payment. That redundancy is the price of not special-casing the QR.
