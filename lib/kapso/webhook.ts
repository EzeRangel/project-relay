import { digitsOnly } from '../phone';

/**
 * A WhatsApp text message sent by the owner.
 *
 * Only what the rest of the app needs is kept: Kapso sends a much larger
 * payload (contact names, conversation metrics, raw Meta statuses) and none of
 * it changes what Relay does with the message.
 */
export interface KapsoInboundMessage {
  /** WhatsApp message id (`wamid.*`). The idempotency key for deliveries. */
  messageId: string;
  /** Sender's number, digits only, including the country code. */
  from: string;
  text: string;
  type: string;
  /** Unix seconds, or null when Kapso sends something unparseable. */
  timestamp: number | null;
  isNewConversation: boolean;
}

export type KapsoIgnoreReason =
  | 'not_a_message_event'
  | 'no_text'
  | 'missing_message_id'
  | 'missing_sender'
  | 'unsupported_payload';

export type KapsoParseResult =
  | { kind: 'message'; message: KapsoInboundMessage }
  | { kind: 'ignored'; reason: KapsoIgnoreReason };

const RECEIVED_EVENT = 'whatsapp.message.received';

type Json = Record<string, unknown>;

function asObject(value: unknown): Json | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
}

/**
 * Turns a Kapso webhook payload into an inbound message, or explains why it
 * should be ignored.
 *
 * `event` is the `X-Webhook-Event` header. When it is absent the direction on
 * the message is used instead, so a missing header does not silently drop the
 * owner's messages.
 */
export function parseKapsoWebhook(
  payload: unknown,
  event: string | null | undefined
): KapsoParseResult {
  const body = asObject(payload);

  if (!body) {
    return { kind: 'ignored', reason: 'unsupported_payload' };
  }

  // Batched deliveries wrap the messages in `data`, which this parser does not
  // handle. Buffering is off for this webhook; fail loudly instead of guessing.
  if (body.batch === true) {
    return { kind: 'ignored', reason: 'unsupported_payload' };
  }

  if (event && event !== RECEIVED_EVENT) {
    return { kind: 'ignored', reason: 'not_a_message_event' };
  }

  const message = asObject(body.message);

  if (!message) {
    return { kind: 'ignored', reason: 'unsupported_payload' };
  }

  const kapso = asObject(message.kapso);

  if (!event && kapso && kapso.direction && kapso.direction !== 'inbound') {
    return { kind: 'ignored', reason: 'not_a_message_event' };
  }

  const messageId = typeof message.id === 'string' ? message.id.trim() : '';

  if (!messageId) {
    return { kind: 'ignored', reason: 'missing_message_id' };
  }

  const conversation = asObject(body.conversation);
  const rawFrom =
    typeof message.from === 'string'
      ? message.from
      : typeof conversation?.phone_number === 'string'
        ? conversation.phone_number
        : '';
  const from = digitsOnly(rawFrom);

  if (!from) {
    return { kind: 'ignored', reason: 'missing_sender' };
  }

  const type = typeof message.type === 'string' ? message.type : 'unknown';
  const textBody = asObject(message.text);
  const text = typeof textBody?.body === 'string' ? textBody.body.trim() : '';

  if (!text) {
    return { kind: 'ignored', reason: 'no_text' };
  }

  const parsedTimestamp = Number(message.timestamp);

  return {
    kind: 'message',
    message: {
      messageId,
      from,
      text,
      type,
      timestamp: Number.isInteger(parsedTimestamp) ? parsedTimestamp : null,
      isNewConversation: body.is_new_conversation === true,
    },
  };
}
