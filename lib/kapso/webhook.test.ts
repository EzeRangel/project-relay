import { describe, it, expect } from 'vitest';
import { parseKapsoWebhook } from './webhook';

const received = {
  message: {
    id: 'wamid.HBgNNjY3NDc5NDI4MxUCABIYFjZDNjJFQjRDNjI0NkQ1RTY1QjM0QjI=',
    timestamp: '1796418213',
    type: 'text',
    from: '526674794283',
    text: { body: 'Cóbrale el anticipo a Ana' },
    kapso: {
      direction: 'inbound',
      status: 'received',
      processing_status: 'pending',
      origin: 'cloud_api',
      has_media: false,
      content: 'Cóbrale el anticipo a Ana',
    },
  },
  conversation: {
    id: 'conv_123',
    contact_name: 'Ezer',
    phone_number: '526674794283',
    status: 'active',
    phone_number_id: '597907523413541',
  },
  is_new_conversation: false,
  phone_number_id: '597907523413541',
};

describe('parseKapsoWebhook', () => {
  it('extracts an inbound text message', () => {
    const result = parseKapsoWebhook(received, 'whatsapp.message.received');

    expect(result).toEqual({
      kind: 'message',
      message: {
        messageId: received.message.id,
        from: '526674794283',
        text: 'Cóbrale el anticipo a Ana',
        type: 'text',
        timestamp: 1796418213,
        isNewConversation: false,
      },
    });
  });

  it('infers an inbound message when the event header is missing', () => {
    const result = parseKapsoWebhook(received, null);

    expect(result.kind).toBe('message');
  });

  it('ignores a delivery status event', () => {
    const result = parseKapsoWebhook(
      {
        message: {
          id: 'wamid.456',
          type: 'text',
          to: '526674794283',
          kapso: { direction: 'outbound', status: 'delivered' },
        },
        phone_number_id: '597907523413541',
      },
      'whatsapp.message.delivered'
    );

    expect(result).toEqual({ kind: 'ignored', reason: 'not_a_message_event' });
  });

  it('ignores a message without text', () => {
    const result = parseKapsoWebhook(
      {
        message: {
          id: 'wamid.789',
          type: 'image',
          from: '526674794283',
          image: { caption: 'Mira' },
          kapso: { direction: 'inbound', status: 'received' },
        },
      },
      'whatsapp.message.received'
    );

    expect(result).toEqual({ kind: 'ignored', reason: 'no_text' });
  });

  it('ignores an empty text', () => {
    const result = parseKapsoWebhook(
      {
        message: {
          id: 'wamid.790',
          type: 'text',
          from: '526674794283',
          text: { body: '   ' },
          kapso: { direction: 'inbound', status: 'received' },
        },
      },
      'whatsapp.message.received'
    );

    expect(result).toEqual({ kind: 'ignored', reason: 'no_text' });
  });

  it('falls back to the conversation phone when message.from is absent', () => {
    const payload = {
      message: {
        id: 'wamid.791',
        type: 'text',
        text: { body: 'hola' },
        kapso: { direction: 'inbound', status: 'received' },
      },
      conversation: { id: 'conv_1', phone_number: '526674794283' },
    };

    const result = parseKapsoWebhook(payload, 'whatsapp.message.received');

    expect(result.kind === 'message' && result.message.from).toBe('526674794283');
  });

  it('ignores a payload with no message id', () => {
    const result = parseKapsoWebhook(
      { message: { type: 'text', from: '526674794283', text: { body: 'hola' } } },
      'whatsapp.message.received'
    );

    expect(result).toEqual({ kind: 'ignored', reason: 'missing_message_id' });
  });

  it('ignores a payload with no sender', () => {
    const result = parseKapsoWebhook(
      { message: { id: 'wamid.792', type: 'text', text: { body: 'hola' } } },
      'whatsapp.message.received'
    );

    expect(result).toEqual({ kind: 'ignored', reason: 'missing_sender' });
  });

  it('ignores a batched envelope it does not understand', () => {
    const result = parseKapsoWebhook({ type: 'whatsapp.message.received', batch: true }, 'whatsapp.message.received');

    expect(result).toEqual({ kind: 'ignored', reason: 'unsupported_payload' });
  });

  it('ignores a non-object payload', () => {
    expect(parseKapsoWebhook('nope', 'whatsapp.message.received')).toEqual({
      kind: 'ignored',
      reason: 'unsupported_payload',
    });
  });
});
