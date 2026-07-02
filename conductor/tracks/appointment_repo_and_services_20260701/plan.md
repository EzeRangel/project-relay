# Plan: Implement Appointment Repository and Core Booking & Reminder Services

Architecture decisions finalized via design grill on 2026-07-01. See `spec.md` for details.

## Phase 0: Test Infrastructure Setup
- [x] Task: Install and configure neon-testing
    - [x] Install: `npm i -D neon-testing`
    - [x] Create `vitest.config.ts` with `neonTesting()` plugin
    - [x] Create `test-setup.ts` with `makeNeonTesting({ apiKey, projectId, autoCloseWebSockets: true })`
    - [x] Add `NEON_API_KEY` and `NEON_PROJECT_ID` to `.env.local` (if not present)
    - [x] Add `vitest` and `neon-testing` scripts to `package.json`

## Phase 1: Repositories (3 repos)
- [x] Task: Create `IAppointmentRepository` interface
    - [x] Define methods: `create`, `createWithServices`, `findOverlapping`, `findUpcomingConfirmed`, `updateStatus`
    - [x] Define types: `Appointment`, `NewAppointment`, `AppointmentStatus`, `AppointmentServiceInput`
- [x] Task: Create `IBusinessScheduleRepository` interface
    - [x] Define method: `findByBusinessIdAndWeekday`
    - [x] Define types: `BusinessSchedule`
- [x] Task: Create `IBusinessSettingsRepository` interface
    - [x] Define method: `findByBusinessId`
    - [x] Define types: `BusinessSettings`
- [x] Task: Write failing integration tests for `DrizzleAppointmentRepository`
    - [x] Test: create appointment
    - [x] Test: create appointment with services (transaction)
    - [x] Test: update status
    - [x] Test: findOverlapping returns overlapping slots (no status filter)
    - [x] Test: findUpcomingConfirmed returns only confirmed appointments in range
- [x] Task: Implement `DrizzleAppointmentRepository`
    - [x] Implement using Drizzle ORM + db.transaction for createWithServices
    - [x] Run tests to pass (Green phase)
    - [x] Verify coverage >80%
- [x] Task: Write failing integration tests for `DrizzleBusinessScheduleRepository`
    - [x] Test: findByBusinessIdAndWeekday returns schedule
    - [x] Test: findByBusinessIdAndWeekday returns null for unconfigured day
- [x] Task: Implement `DrizzleBusinessScheduleRepository`
    - [x] Run tests to pass (Green phase)
    - [x] Verify coverage >80%
- [x] Task: Write failing integration tests for `DrizzleBusinessSettingsRepository`
    - [x] Test: findByBusinessId returns settings
- [x] Task: Implement `DrizzleBusinessSettingsRepository`
    - [x] Run tests to pass (Green phase)
    - [x] Verify coverage >80%
- [x] Task: Conductor - User Manual Verification 'Phase 1: Repositories' (Protocol in workflow.md)

## Phase 2: Booking Service Integration
- [x] Task: Refactor `BookingService` constructor for DI
    - [x] Remove hardcoded `new Drizzle*Repository()` calls
    - [x] Accept repos via constructor parameters
- [x] Task: Create `BookingError` domain error class
    - [x] Define codes: `OUTSIDE_BUSINESS_HOURS`, `SLOT_OVERLAP`, `SERVICE_UNAVAILABLE`
- [x] Task: Write unit tests for `BookingService.createAppointment`
    - [x] Test: appointment created when slot is open and no overlap
    - [x] Test: rejected when outside business hours → `OUTSIDE_BUSINESS_HOURS`
    - [x] Test: rejected when overlapping a confirmed appointment → `SLOT_OVERLAP`
    - [x] Test: allowed when overlapping a cancelled appointment (filtered by service)
- [x] Task: Implement `BookingService.createAppointment`
    - [x] Convert Date → weekday + local time for schedule query
    - [x] Validate against business schedule
    - [x] Check overlaps via `findOverlapping` + status filter
    - [x] Create appointment + services atomically via `createWithServices`
    - [x] Run tests to pass (Green phase)
    - [x] Verify coverage >80%
- [x] Task: Conductor - User Manual Verification 'Phase 2: Booking Service Integration' (Protocol in workflow.md)

## Phase 3: Reminder Service Integration
- [x] Task: Refactor `ReminderService` constructor for DI
    - [x] Accept repos via constructor parameters
- [x] Task: Write unit tests for `ReminderService.processReminders`
    - [x] Test: enqueues reminder job for confirmed appointment within window
    - [x] Test: skips appointment that already has pending reminder job (dedup)
    - [x] Test: reads defaultReminderHours from settings
    - [x] Test: does nothing when no upcoming confirmed appointments
- [x] Task: Implement `ReminderService.processReminders`
    - [x] Read defaultReminderHours from BusinessSettingsRepository
    - [x] Query findUpcomingConfirmed in [now, now + window)
    - [x] Check existing jobs for dedup
    - [x] Enqueue appointment.reminder jobs
    - [x] Run tests to pass (Green phase)
    - [x] Verify coverage >80%
- [x] Task: Conductor - User Manual Verification 'Phase 3: Reminder Service Integration' (Protocol in workflow.md)

## Phase 4: Review Fixes
- [x] Task: Apply review suggestions 83b0576
