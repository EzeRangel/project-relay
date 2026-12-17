# Relay — Domain Glossary

## Principles

- **Repositories own data queries, Services own business rules.**
  Repositories expose raw queries (find, create, update). Services compose those queries into domain logic (availability validation, overlap prevention).

- **One repository per table.**
  Each repository wraps exactly one database table. `BusinessScheduleRepository` wraps `business_schedules`; `AppointmentRepository` wraps `appointments`. No cross-table repositories.

- **Constructor injection for services.**
  Services receive repositories via constructor parameters (no DI container). The caller (route handler or factory) instantiates and wires dependencies.

- **AppointmentRepository owns cross-table writes.**
  When an appointment needs both `appointments` and `appointment_services` rows written atomically, the repository exposes `createWithServices()` that wraps both inserts in a database transaction. Services remain unaware of the junction table.

- **Timestamps stored in business timezone.**
  `appointments.startsAt` / `endsAt` are stored in the business's local timezone (not UTC). Slot validation and overlap checks operate in local time. UTC conversion only occurs at API boundaries if needed.

- **Reminder deduplication via jobs table.**
  Before enqueuing an `appointment.reminder` job, the ReminderService checks whether a pending/processing job with the same `appointmentId` already exists. No `lastRemindedAt` column is used in the MVP.

- **Overlap query is raw; status filtering is in the service.**
  `findOverlapping` returns all overlapping appointments regardless of status. The BookingService decides which statuses constitute a blocking overlap.

- **Time conversion lives in the service, not the repository.**
  The BookingService converts a `Date` to `weekday` number + time string before querying `BusinessScheduleRepository`. The repo only knows about `businessId` and `weekday`.

- **Integration tests use `neon-testing` for ephemeral Neon branches.**
  Each test file gets a disposable Neon branch via the `neon-testing` Vitest plugin. Branches are auto-created, migrated, and destroyed. No manual `neonctl` scripting.

- **Domain errors are typed exceptions.**
  `BookingError` extends `Error` with a string literal `code` property. The conversation router catches and maps codes to user-facing messages.

- **`[start, end)` overlap semantics.**
  Two intervals overlap iff `aStart < bEnd AND aEnd > bStart`. An appointment ending exactly when another starts is NOT an overlap.

- **`findOverlapping` accepts `(businessId, startsAt, endsAt)` — all `Date`.**
  No `excludeAppointmentId` parameter. YAGNI.

- **Reminder service queries via `findUpcomingConfirmed(businessId, from, to)`.**
  A dedicated method on `IAppointmentRepository`. Returns only confirmed appointments in the date range.

- **Reminder window comes from `business_settings`.**
  `ReminderService` reads `defaultReminderHours` via a `BusinessSettingsRepository` each cycle. No hardcoded values.

## Commitments and payments (v0.2)

- **A Commitment is the business truth; a Charge is a request to pay.**
  The commitment holds what the client owes: client, service, date, total, optional deposit. The charge holds what was asked of the payer. They only diverge in demo mode.

- **A Charge is not a Payment.**
  A charge is a CoDi payment request (push or QR; `link` only in old rows, since v1 has no payment links). A payment is a settled transfer, identified by Pey's `transactionId`. One charge may produce zero, one, or many payments: a QR is payable until it expires, and the demo QR never expires. See `docs/adr/0002-cobro-no-es-pago.md`.

- **Two amounts per charge.**
  `amount_cents` is what the client owes. `charged_amount_cents` is what was actually sent to Pey. In demo mode the second is one cent and the first is untouched. Never collapse them.

- **Commitments advance on payment, not on charge.**
  Sending a push moves no money. `AWAITING_DEPOSIT` becomes `CONFIRMED` when the deposit is paid, never when the request is sent. Once the payments cover the total it becomes `SETTLED`, even when the only charge was the deposit.

- **A demo charge has no commitment.**
  Charges created for the public demo exist so anyone can pay and watch the project react. They never touch a commitment's balance.

- **Only the owner's `SÍ` executes a charge.**
  A draft becomes executable through one act: an owner message matching the confirmation pattern, arriving after the draft exists. The model cannot produce it.

- **An appointment with no deposit also waits for the owner's `SÍ`.**
  It stays `draft`, and the Client hears nothing, until the owner confirms it; a `No` cancels it. `SÍ` and `No` answer the newest pending action only, whether it is a charge or an appointment.

- **The model never produces an amount, a phone number, or a confirmation.**
  Amounts are computed in code from the commitment; phones come from the database. The model interprets language and chooses tools.

- **The payer's financial data is never stored.**
  Pey webhooks carry the payer's CLABE. Only an allowlisted set of fields is persisted; the raw payload is never written.

## Client messages (v0.3)

- **A Client is not a Customer.**
  A Customer is a persisted row in `customers`. A Client is the person on the other side of the WhatsApp conversation, identified by name and phone, whether or not she exists as a Customer. The Owner is the person who runs the business.

- **A payment confirmation is not a reminder.**
  Relay's outbound message to the Client confirms what already happened: an anticipo was received, the balance was settled, or the place was held without a deposit. Reminders and cancellations are separate capabilities; a payment confirmation does not imply them.

- **Three kinds, one concept.**
  A payment confirmation is `appointment` (no deposit), `deposit` (anticipo received) or `balance` (balance settled). They share channel and copy rules; they are not three features.

- **The Client reads "apartada"; the database says `confirmed`.**
  `confirmed` is the persisted status. The human phrase for both Owner and Client is "tu cita quedó apartada". Relay does not call an appointment "confirmada" in copy.

- **A deposit is "anticipo", never "depósito".**
  The persisted field is `deposit_amount_cents`; the word the Client sees is "anticipo".

- **A confirmation states the debt, not the transfer.**
  The amount in a payment confirmation is the charge's business amount (`amount_cents`), never the settled cents. In demo mode the transfer is one cent and the confirmation still states the real anticipo.

- **The Client does not converse with Relay.**
  In v0.3 the Client only receives messages. Inbound messages from her are ignored; she talks to the business, not to Relay. A two-way client conversation is a different capability.

- **A recorded Payment is assumed to pay its Charge in full.**
  Partial payments are not modeled: a payment advances the commitment by the charge's business amount. If Pey ever reports partials (links), the model must change before a confirmation may state an amount.

- **The Client's phone is national; the country code is a channel concern.**
  Commitments store ten digits. `52` is added only when talking to WhatsApp; the CoDi push keeps receiving the national form.
