# Implementation Plan: Conversation Engine

## Phase 1: Database and Repositories [checkpoint: 5765832]
- [x] Task: Create `conversations` and `messages` tables in `db/schema.ts`
- [x] Task: Generate and apply database migrations (0007_brief_pete_wisdom)
- [x] Task: Implement `IConversationRepository` interface
- [x] Task: Implement `IMessageRepository` interface
- [x] Task: Implement `DrizzleConversationRepository` with tests
- [x] Task: Implement `DrizzleMessageRepository` with tests
- [x] Task: Conductor - User Manual Verification 'Phase 1: Database and Repositories' (Protocol in workflow.md)

## Phase 2: Domain Logic & FSM
- [ ] Task: Define FSM Types (states, intents, stateData, transition table) in `services/conversation/types.ts`
- [ ] Task: Implement `IIntentParser` interface and its deterministic `ButtonIntentParser`
- [ ] Task: Implement `stateData` helpers (create, update, clear, incrementInvalidAttempts)
- [ ] Task: Implement state handlers (START, SERVICE, DATE, TIME, CONFIRMATION, BOOKED, HUMAN)
- [ ] Task: Implement `ConversationEngine` domain service with processMessage()
- [ ] Task: Add `getAvailableSlots()` method to `BookingService`
- [ ] Task: Add Unit Tests for all FSM state transitions in `ConversationEngine.test.ts`
- [ ] Task: Conductor - User Manual Verification 'Phase 2: Domain Logic & FSM' (Protocol in workflow.md)

## Phase 3: Route Handler & Integration
- [ ] Task: Create Kapso webhook route handler in `app/api/webhook/route.ts`
- [ ] Task: Wire `ConversationEngine` + `BookingService` + repositories in the handler
- [ ] Task: Implement reply rendering (text, list, buttons payloads)
- [ ] Task: Add integration tests for the full message → reply flow
- [ ] Task: Conductor - User Manual Verification 'Phase 3: Route Handler & Integration' (Protocol in workflow.md)
