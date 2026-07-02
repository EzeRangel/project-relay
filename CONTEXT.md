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

