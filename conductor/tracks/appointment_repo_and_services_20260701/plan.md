# Plan: Implement Appointment Repository and Core Booking & Reminder Services

## Phase 1: Appointment Repository
- [ ] Task: Create unit tests for Appointment Repository
    - [ ] Write failing test to verify appointment creation in database
    - [ ] Write failing test to verify status updates (e.g. pending to confirmed)
    - [ ] Write failing test to verify slot availability and overlap checks
- [ ] Task: Implement IAppointmentRepository and DrizzleAppointmentRepository
    - [ ] Define `IAppointmentRepository` interface
    - [ ] Implement `DrizzleAppointmentRepository` using Drizzle ORM
    - [ ] Run test suite to verify tests pass (Green phase)
    - [ ] Verify test coverage is >80% for these files
- [ ] Task: Conductor - User Manual Verification 'Phase 1: Appointment Repository' (Protocol in workflow.md)

## Phase 2: Booking Service Integration
- [ ] Task: Create unit tests for BookingService appointment logic
    - [ ] Write failing test to verify appointment creation when slots are open
    - [ ] Write failing test to verify rejection when slot is outside business hours
    - [ ] Write failing test to verify rejection when slot overlaps with an existing appointment
- [ ] Task: Implement BookingService logic
    - [ ] Update `BookingService` to integrate `DrizzleAppointmentRepository`
    - [ ] Implement time-slot checking and validation rules
    - [ ] Run test suite to verify tests pass (Green phase)
    - [ ] Verify test coverage is >80% for these files
- [ ] Task: Conductor - User Manual Verification 'Phase 2: Booking Service Integration' (Protocol in workflow.md)

## Phase 3: Reminder Service Integration
- [ ] Task: Create unit tests for ReminderService logic
    - [ ] Write failing test to verify upcoming appointment querying (within next 24 hours)
    - [ ] Write failing test to verify reminder jobs are correctly enqueued in the JobRepository
- [ ] Task: Implement ReminderService logic
    - [ ] Update `ReminderService` to query upcoming appointments
    - [ ] Enqueue `appointment.reminder` job payloads
    - [ ] Run test suite to verify tests pass (Green phase)
    - [ ] Verify test coverage is >80% for these files
- [ ] Task: Conductor - User Manual Verification 'Phase 3: Reminder Service Integration' (Protocol in workflow.md)
