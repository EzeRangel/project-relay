export type ConversationState = 'START' | 'SERVICE' | 'DATE' | 'TIME' | 'CONFIRMATION' | 'BOOKED' | 'HUMAN';

export type Intent =
  | 'BOOK_APPOINTMENT'
  | 'SELECT_SERVICE'
  | 'CONFIRM_ADD_SERVICE'
  | 'DECLINE_ADD_SERVICE'
  | 'SELECT_DATE'
  | 'SELECT_TIME_PERIOD'
  | 'SELECT_TIME'
  | 'CONFIRM_BOOKING'
  | 'CANCEL_BOOKING'
  | 'TALK_TO_HUMAN'
  | 'INVALID';

export interface StateData {
  serviceIds: number[];
  currentServiceId?: number;
  servicePhase?: 'selecting' | 'confirming';
  selectedDate?: string; // YYYY-MM-DD
  selectedTime?: string; // HH:MM
  invalidAttemptsCount: number;
  weekOffset?: number; // 0 = this week, 1 = next week, etc.
  timeOfDay?: 'morning' | 'afternoon';
}

export type TransitionTable = Record<ConversationState, Partial<Record<Intent, ConversationState>>>;

export const TRANSITION_TABLE: TransitionTable = {
  START: {
    BOOK_APPOINTMENT: 'SERVICE',
    TALK_TO_HUMAN: 'HUMAN',
  },
  SERVICE: {
    SELECT_SERVICE: 'SERVICE',
    CONFIRM_ADD_SERVICE: 'SERVICE',
    DECLINE_ADD_SERVICE: 'DATE',
    CANCEL_BOOKING: 'START',
    TALK_TO_HUMAN: 'HUMAN',
  },
  DATE: {
    SELECT_DATE: 'TIME',
    CANCEL_BOOKING: 'START',
    TALK_TO_HUMAN: 'HUMAN',
  },
  TIME: {
    SELECT_TIME_PERIOD: 'TIME',
    SELECT_TIME: 'CONFIRMATION',
    CANCEL_BOOKING: 'START',
    TALK_TO_HUMAN: 'HUMAN',
  },
  CONFIRMATION: {
    CONFIRM_BOOKING: 'BOOKED',
    CANCEL_BOOKING: 'START',
    TALK_TO_HUMAN: 'HUMAN',
  },
  BOOKED: {
    BOOK_APPOINTMENT: 'START',
    CANCEL_BOOKING: 'START',
    SELECT_SERVICE: 'START',
    SELECT_DATE: 'START',
    SELECT_TIME: 'START',
    SELECT_TIME_PERIOD: 'START',
    CONFIRM_BOOKING: 'START',
    CONFIRM_ADD_SERVICE: 'START',
    DECLINE_ADD_SERVICE: 'START',
    INVALID: 'START',
    TALK_TO_HUMAN: 'HUMAN',
  },
  HUMAN: {
    BOOK_APPOINTMENT: 'START',
  },
};
