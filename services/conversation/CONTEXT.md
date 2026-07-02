# Conversation States (FSM)

The conversation flow is a deterministic finite state machine. Each conversation tracks its current state.

- **START** — Initial state. Greeting sent, waiting for customer intent.
- **SERVICE** — Customer is selecting a service (from available list).
- **DATE** — Customer is selecting/entering a date.
- **TIME** — Customer is selecting/entering a time slot.
- **CONFIRMATION** — Reviewing the booking summary, awaiting confirmation.
- **BOOKED** — Appointment booked. Conversation is complete.
- **HUMAN** — Escalated to human operator. Bot stops processing.

## Conversation Lifecycle

- **One active conversation per customer per business.** A new incoming message from a customer finds or creates their active conversation. Conversations do not auto-close after booking — the customer can restart the flow from `BOOKED` to book another appointment.
- **BOOKED restarts to START on any input.** Sending a message in `BOOKED` clears `stateData` and transitions to `START` with a fresh greeting.

## Intents

Deterministic intents parsed from WhatsApp interactive button/list payloads:

- `BOOK_APPOINTMENT` — Customer wants to book
- `SELECT_SERVICE` — Customer selects a service
- `CONFIRM_ADD_SERVICE` — Customer wants to add another service
- `DECLINE_ADD_SERVICE` — Customer finished selecting services
- `SELECT_DATE` — Customer picks a date
- `SELECT_TIME` — Customer picks a time slot
- `CONFIRM_BOOKING` — Customer confirms the appointment
- `CANCEL_BOOKING` — Customer cancels mid-flow
- `TALK_TO_HUMAN` — Customer requests human operator
- `INVALID` — Input unrecognised for current state

## Error Handling

- **Invalid input re-presents current state.** On `INVALID` intent, the bot replies with a generic "No entendí" and re-sends the current state's prompt.
- **Escalation after 3 consecutive failures.** If the same state produces 3 `INVALID` intents in a row (tracked in `stateData.invalidAttempts`), the conversation auto-escalates to `HUMAN`.

## Date Selection (DATE state)

Two-level list navigation:
1. Week selection: "Esta semana", "Próxima semana", "En 2 semanas"
2. Day selection: specific days with available schedule within the chosen week

## Time Selection (TIME state)

Two-stage pagination:
1. Block selection: "Mañana" (antes 13:00) or "Tarde" (13:00+)
2. Slot selection: available slots computed via `BookingService.getAvailableSlots()`

## HUMAN State Behavior

- Bot sends "Te paso con un humano, en breve te atenderán" on entry.
- After that, bot ignores all incoming messages — the route handler skips `ConversationEngine` for conversations in `HUMAN`.
- A human operator must close the conversation (set `status = 'closed'`) to allow a new active conversation.

## Transition Table

Centralized mapping of `(currentState, intent) → nextState`. Handlers may intercept before the table is consulted.

| currentState | intent | nextState |
|---|---|---|
| START | `BOOK_APPOINTMENT` | SERVICE |
| START | `TALK_TO_HUMAN` | HUMAN |
| SERVICE | `DECLINE_ADD_SERVICE` | DATE |
| SERVICE | `CANCEL_BOOKING` | START |
| SERVICE | `TALK_TO_HUMAN` | HUMAN |
| DATE | `SELECT_DATE` | TIME |
| DATE | `CANCEL_BOOKING` | START |
| DATE | `TALK_TO_HUMAN` | HUMAN |
| TIME | `SELECT_TIME` | CONFIRMATION |
| TIME | `CANCEL_BOOKING` | START |
| TIME | `TALK_TO_HUMAN` | HUMAN |
| CONFIRMATION | `CONFIRM_BOOKING` | BOOKED |
| CONFIRMATION | `CANCEL_BOOKING` | START |
| CONFIRMATION | `TALK_TO_HUMAN` | HUMAN |
| BOOKED | *(any)* | START |
| HUMAN | *(any)* | HUMAN |

Transitions intercepted by handlers (no table entry needed):
- `SERVICE + SELECT_SERVICE`: handler adds service, stays in SERVICE
- `SERVICE + CONFIRM_ADD_SERVICE`: handler flips to `selecting`, stays in SERVICE

## Conversation Engine Handlers

Each FSM state has a handler that processes the intent and mutates `stateData`. The handler runs *before* the centralized transition table. If the handler does not intercept, the transition table determines `nextState`.

- **SERVICE handler:** Manages multi-service sub-flow via `stateData.servicePhase` (`'selecting'` / `'confirming'`). Calls `BookingService.getAvailableServices()`.
- **DATE handler:** Calls `BusinessService` or computes available weeks/days. Stores `selectedDate`.
- **TIME handler:** Calls `BookingService.getAvailableSlots(businessId, selectedDate)`. Stores `selectedTime`.
- **CONFIRMATION handler:** Calls `BookingService.createAppointment()`.
- **BOOKED handler:** Any input resets to START.

## State Data

The `conversations.stateData` field accumulates booking information as the customer progresses through the FSM. Shape is consistent across states:

```typescript
type StateData = {
  selectedServiceIds: number[];
  servicePhase?: 'selecting' | 'confirming';
  selectedDate?: string;    // "YYYY-MM-DD"
  selectedTime?: string;    // "HH:mm"
}
```

- `servicePhase` is used only in `SERVICE` state to track whether the bot is currently showing the service list (`selecting`) or asking if the customer wants more services (`confirming`).
- Multiple services are supported per appointment.
