# Specification: Conversation Engine

## Overview
The Conversation Engine is Layer 2 of the Relay backend architecture. It sits between the Kapso Webhook Route Handler and the Domain Services (e.g., `BookingService`).
Its responsibility is to process incoming WhatsApp messages, determine the conversation state (FSM), and execute the corresponding business logic.
It is currently deterministic (based on states and button/list IDs), but the design must allow for injecting an LLM (Intent Parser) in the future.

## Functional Requirements
1. **Models and Repositories**:
   - `conversations` and `messages` tables exist in `db/schema.ts` (migration 0007).
   - `IConversationRepository`: findActiveByBusinessAndPhone, create, updateState, updateStateData, close.
   - `IMessageRepository`: create, findByConversationId.

2. **Finite State Machine (FSM)**:
   - States: `START`, `SERVICE`, `DATE`, `TIME`, `CONFIRMATION`, `BOOKED`, `HUMAN`.
   - Centralized transition table mapping `(currentState, intent) → nextState`.
   - Handlers may intercept transitions (mutate stateData, stay in same state) before the table is consulted.

3. **Intents**:
   - `BOOK_APPOINTMENT`, `SELECT_SERVICE`, `CONFIRM_ADD_SERVICE`, `DECLINE_ADD_SERVICE`
   - `SELECT_DATE`, `SELECT_TIME`, `CONFIRM_BOOKING`, `CANCEL_BOOKING`, `TALK_TO_HUMAN`, `INVALID`

4. **Multi-Service Support**:
   - SERVICE state uses `stateData.servicePhase` (`selecting` / `confirming`) to manage adding multiple services.
   - After each selection, customer is asked if they want another service.

5. **Date Selection**:
   - Two-level lists: week selection (esta semana, próxima semana, en 2 semanas) → day selection.

6. **Time Selection**:
   - Two-stage pagination: morning (antes 13:00) / afternoon (13:00+) → available slots.

7. **Error Handling**:
   - Invalid input: reply generic error + re-present current state options.
   - After 3 consecutive INVALID intents in the same state: auto-escalate to HUMAN.

8. **Design for Future LLM Integration**:
   - Abstract intent parsing via `IIntentParser` interface so that it currently resolves button/list selection IDs, but can easily be replaced by an LLM-based intent parser for free-text messages later.

9. **HUMAN State**:
   - Bot sends "Te paso con un humano, en breve te atenderán" on entry.
   - Bot ignores subsequent messages until a human operator closes the conversation.

## Non-Functional Requirements
- 100% test coverage for the state machine and data layer.
- Constructor-based dependency injection (e.g., injecting repositories and the `IIntentParser` into the `ConversationEngine`).
