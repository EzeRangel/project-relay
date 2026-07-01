# Specification: Implement Appointment Repository and Core Booking & Reminder Services

## Overview
This track implements the database access layer for Appointments and resolves stubs for two critical domain services: `BookingService` and `ReminderService`. This completes the backend core necessary for handling real scheduling data in Project Relay.

## Functional Requirements
1. **Appointment Repository (`IAppointmentRepository`)**:
   - Save a new appointment.
   - Insert associated services into `appointmentServices` junction table in a transaction.
   - Check if a salon business is open at a given day/time.
   - Check if a date/time slot overlaps with any existing bookings.
   - Update appointment status (`pending`, `confirmed`, `cancelled`, `completed`, `no_show`).
2. **Booking Service (`BookingService`) Integration**:
   - Replace placeholder logic to create real appointments in database using `AppointmentRepository`.
   - Validate proposed appointment starts/ends times against the salon's schedule (`businessSchedules`).
   - Prevent overlapping bookings.
3. **Reminder Service (`ReminderService`) Integration**:
   - Query appointments occurring in the next N hours (default 24h) that haven't been reminded.
   - Enqueue reminder tasks in `jobs` via the `JobRepository`.

## Acceptance Criteria
- Full TypeScript compilation passes without errors.
- Database operations (inserting, searching, updating appointments) must be successfully abstracted and functional via Drizzle.
- Overlapping bookings must be rejected during slot validation.
- Unit tests written and passing.
