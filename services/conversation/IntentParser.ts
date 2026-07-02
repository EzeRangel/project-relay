import { ConversationState, Intent } from './types';

export interface MessageInput {
  text?: string;
  buttonId?: string;
  listRowId?: string;
  whatsappMessageId?: string;
}

export interface IIntentParser {
  parseIntent(input: MessageInput, currentState: ConversationState): Intent;
}

export class ButtonIntentParser implements IIntentParser {
  parseIntent(input: MessageInput, currentState: ConversationState): Intent {
    const { text, buttonId, listRowId } = input;
    const cleanText = text ? text.trim().toLowerCase() : '';

    // Any state can trigger TALK_TO_HUMAN if the user asks for it or uses a button/list
    if (cleanText === 'humano' || cleanText === 'hablar con humano' || buttonId === 'btn_talk_to_human') {
      return 'TALK_TO_HUMAN';
    }

    // Handle global CANCEL_BOOKING intent from text or buttons
    if (cleanText === 'cancelar' || buttonId === 'btn_cancel_booking') {
      return 'CANCEL_BOOKING';
    }

    switch (currentState) {
      case 'START':
        if (cleanText === 'reservar' || cleanText === 'agendar' || buttonId === 'btn_book_appointment') {
          return 'BOOK_APPOINTMENT';
        }
        break;

      case 'SERVICE':
        if (listRowId && listRowId.startsWith('srv_')) {
          return 'SELECT_SERVICE';
        }
        if (buttonId === 'btn_add_service_yes' || cleanText === 'sí' || cleanText === 'si') {
          return 'CONFIRM_ADD_SERVICE';
        }
        if (buttonId === 'btn_add_service_no' || cleanText === 'no') {
          return 'DECLINE_ADD_SERVICE';
        }
        break;

      case 'DATE':
        if (listRowId && listRowId.startsWith('dt_')) {
          return 'SELECT_DATE';
        }
        if (buttonId && buttonId.startsWith('btn_week_')) {
          return 'SELECT_DATE'; // To choose week, we stay in DATE state
        }
        break;

      case 'TIME':
        if (listRowId && listRowId.startsWith('tm_')) {
          return 'SELECT_TIME';
        }
        if (buttonId === 'btn_time_morning' || buttonId === 'btn_time_afternoon') {
          return 'SELECT_TIME_PERIOD';
        }
        break;

      case 'CONFIRMATION':
        if (buttonId === 'btn_confirm_booking' || cleanText === 'confirmar' || cleanText === 'sí' || cleanText === 'si') {
          return 'CONFIRM_BOOKING';
        }
        break;

      case 'BOOKED':
        if (cleanText === 'agendar otra' || buttonId === 'btn_book_appointment') {
          return 'BOOK_APPOINTMENT';
        }
        break;

      case 'HUMAN':
        break;
    }

    return 'INVALID';
  }
}
