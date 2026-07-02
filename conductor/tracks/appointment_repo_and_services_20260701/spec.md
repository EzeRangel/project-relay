# Specification: Implement Appointment Repository and Core Booking & Reminder Services

## Overview
This track implements the database access layer for Appointments and resolves stubs for two critical domain services: `BookingService` and `ReminderService`. This completes the backend core necessary for handling real scheduling data in Project Relay.

## Architecture Decisions (design grill 2026-07-01)

### Repository / Service Boundary
- Repositories expose raw data queries only (find, create, update).
- Services contain all business rules (availability validation, overlap prevention, status filtering).
- One repository per database table.

### New Repositories
| Repository | Table | Key Methods |
|---|---|---|
| `IAppointmentRepository` | `appointments` | `create()`, `createWithServices()`, `findOverlapping()`, `findUpcomingConfirmed()`, `updateStatus()` |
| `IBusinessScheduleRepository` | `business_schedules` | `findByBusinessIdAndWeekday()` |
| `IBusinessSettingsRepository` | `business_settings` | `findByBusinessId()` |

### Existing Repositories (unchanged)
- `ICustomerRepository`, `IServiceRepository`, `IJobRepository`

### Services
- **BookingService**: Receives repos via constructor injection. Exposes `createAppointment()` that validates against schedule, checks overlaps (via `findOverlapping` + status filter), and persists via `createWithServices`. Throws `BookingError` with `code` on failure.
- **ReminderService**: Receives repos via constructor injection. Exposes `processReminders()` that reads `defaultReminderHours` from settings, queries `findUpcomingConfirmed()`, and enqueues `appointment.reminder` jobs. Deduplicates by checking existing pending/processing jobs.

### Data Conventions
- Appointment timestamps stored in business timezone (not UTC). — See ADR 0001.
- Overlap semantics: `[start, end)` — back-to-back is not an overlap.
- `findOverlapping` returns all statuses; service filters by blocking statuses.

### Testing
- **Unit tests** for services: mock repository interfaces.
- **Integration tests** for Drizzle implementations: ephemeral Neon branches via [`neon-testing`](https://github.com/starmode-base/neon-testing) (Vitest plugin). Each test file gets its own clean branch with production schema; branches are auto-created and auto-destroyed.
- **Setup**: `NEON_API_KEY` and `NEON_PROJECT_ID` env vars required for integration tests. `neon-testing` handles branch lifecycle; `drizzle-kit` push or migrate runs automatically.

## Functional Requirements
1. **Appointment Repository (`IAppointmentRepository`)**:
   - Save a new appointment.
   - Insert associated services into `appointmentServices` junction table in a transaction.
   - Query overlapping appointments by time range (raw, no status filter).
   - Query upcoming confirmed appointments by date range.
   - Update appointment status (`pending`, `confirmed`, `cancelled`, `completed`, `no_show`).
2. **Business Schedule Repository (`IBusinessScheduleRepository`)**:
   - Query schedule for a given business and weekday.
3. **Business Settings Repository (`IBusinessSettingsRepository`)**:
   - Query settings for a given business.
4. **Booking Service Integration**:
   - Replace placeholder logic to create real appointments in database using `IAppointmentRepository`.
   - Validate proposed appointment times against the salon's schedule (`IBusinessScheduleRepository`).
   - Prevent overlapping bookings (query `IAppointmentRepository.findOverlapping`, filter by status).
   - Throw typed `BookingError` on validation failure.
5. **Reminder Service Integration**:
   - Read `defaultReminderHours` from `IBusinessSettingsRepository`.
   - Query appointments occurring in the next N hours (from settings) that are confirmed.
   - Deduplicate against existing pending/processing jobs.
   - Enqueue `appointment.reminder` jobs via `IJobRepository`.

## Out of Scope
- Conversation router (future track).
- Route handlers (future track).
- Job handler for sending WhatsApp reminders (future track).
- Cron job endpoint (future track).
- Schema migrations (all needed tables exist).
- Re-scheduling or appointment editing features.

## Acceptance Criteria
- Full TypeScript compilation passes without errors.
- Database operations (inserting, searching, updating appointments) must be successfully abstracted and functional via Drizzle.
- Overlapping bookings must be rejected during slot validation.
- Unit tests written and passing.
- Integration tests against Neon branch pass.
- Code coverage >80% for new files.

## References
- ADR 0001: Timestamps in Business Timezone
- CONTEXT.md (domain glossary)
