import { formatWhen } from '../agent/dates';
import { formatPesos } from '../agent/format';
import { KapsoError } from '../kapso/client';
import { logEvent, phoneTag } from '../log';
import { toMxInternational } from '../phone';
import type { Commitment } from '../../repositories/interfaces/ICommitmentRepository';

/**
 * Payment confirmations to the Client.
 *
 * Relay tells the Client what already happened: her place was held without a
 * deposit (`appointment`), her anticipo arrived (`deposit`) or her balance was
 * settled (`balance`). The copy is composed here from committed data, never by
 * the model. This module has no database dependency and never throws: a
 * failed send is a result, so it can never undo a payment or a declaration.
 */

export type ClientConfirmationKind = 'appointment' | 'deposit' | 'balance';

/** The commitment fields a confirmation needs. */
export type ConfirmationCommitment = Pick<
  Commitment,
  'id' | 'clientName' | 'clientPhone' | 'service' | 'scheduledAt'
>;

export type ClientConfirmation =
  | { kind: 'appointment'; commitment: ConfirmationCommitment }
  | {
      kind: 'deposit' | 'balance';
      commitment: ConfirmationCommitment;
      /** The charge's business amount, never the settled cents. */
      amountCents: number;
    };

export type ClientNotifyFailure =
  | { status: 'failed'; error: 'invalid_phone' | 'timeout' }
  | { status: 'failed'; error: 'send_failed'; httpStatus?: number; code?: number };

export type ClientNotifyResult = { status: 'sent'; messageId: string | null } | ClientNotifyFailure;

/** Sends one payment confirmation. Never throws. */
export interface ClientNotifier {
  notify(input: ClientConfirmation): Promise<ClientNotifyResult>;
}

/** The slice of `KapsoClient` the notifier uses. */
export interface ClientMessenger {
  sendText(to: string, body: string): Promise<unknown>;
}

/** One paragraph, no emoji, no markdown. The Client reads "apartada". */
export function buildClientConfirmation(input: ClientConfirmation): string {
  const { clientName, service, scheduledAt } = input.commitment;
  const when = formatWhen(scheduledAt);

  switch (input.kind) {
    case 'appointment':
      return `Hola ${clientName}: tu cita de ${service} quedó apartada para ${when}. Te esperamos.`;
    case 'deposit':
      return `Hola ${clientName}: recibimos tu anticipo de ${formatPesos(input.amountCents)}. Tu cita de ${service} quedó apartada para ${when}. Te esperamos.`;
    case 'balance':
      return `Hola ${clientName}: recibimos tu pago de ${formatPesos(input.amountCents)}. Tu cita de ${service} del ${when} quedó liquidada. Gracias.`;
  }
}

/** The separate message the Owner receives when the Client was not reached. */
export function ownerWarning(clientName: string, failure: ClientNotifyFailure): string {
  return failure.error === 'invalid_phone'
    ? `No tengo un teléfono válido de ${clientName}, no pude avisarle.`
    : `No pude avisarle a ${clientName} por WhatsApp.`;
}

/** A notifier that sends through Kapso (or any messenger with `sendText`). */
export function createClientNotifier(messenger: ClientMessenger): ClientNotifier {
  return {
    async notify(input) {
      const { commitment, kind } = input;
      const destination = toMxInternational(commitment.clientPhone);
      const base = {
        kind,
        commitmentId: commitment.id,
        phoneTag: phoneTag(destination ?? commitment.clientPhone),
      };

      if (!destination) {
        logEvent('client.notify.failed', { ...base, error: 'invalid_phone' });
        return { status: 'failed', error: 'invalid_phone' };
      }

      try {
        const sent = await messenger.sendText(destination, buildClientConfirmation(input));
        logEvent('client.notify.sent', base);
        return { status: 'sent', messageId: readMessageId(sent) };
      } catch (error) {
        const failure = describeFailure(error);
        // Only the status and the WhatsApp code: the provider body may
        // contain the phone number.
        logEvent('client.notify.failed', { ...base, ...omitStatus(failure) });
        return failure;
      }
    },
  };
}

function readMessageId(sent: unknown): string | null {
  if (typeof sent !== 'object' || sent === null) return null;
  const id = (sent as { messageId?: unknown }).messageId;
  return typeof id === 'string' && id ? id : null;
}

function describeFailure(error: unknown): ClientNotifyFailure {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return { status: 'failed', error: 'timeout' };
  }

  if (error instanceof KapsoError) {
    return {
      status: 'failed',
      error: 'send_failed',
      httpStatus: error.status,
      ...(error.code !== null ? { code: error.code } : {}),
    };
  }

  return { status: 'failed', error: 'send_failed' };
}

function omitStatus(failure: ClientNotifyFailure): Omit<ClientNotifyFailure, 'status'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { status, ...rest } = failure;
  return rest;
}
