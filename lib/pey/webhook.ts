import { z } from 'zod';
import { pesosToCents } from './client';

export type PeyPaymentEventType = 'codi.pn.payment_received' | 'codi.qr.payment_received';

/**
 * A Pey payment event, normalized for Relay.
 *
 * `payload` is the allowlisted subset that may be persisted: the payer's
 * CLABE and tracking key never make it into the database.
 */
export interface PeyPaymentEvent {
  type: PeyPaymentEventType;
  transactionId: string;
  amountCents: number;
  datePaid: Date;
  concept: string;
  /** Present for QR payments; correlates with `charges.pey_charge_id`. */
  codiQrId?: string;
  payload: Record<string, unknown>;
}

const metadata = z.object({
  description: z.string().optional(),
  numRef: z.string().optional(),
});

const base = z.object({
  amount: z.number().positive(),
  datePaid: z.number().int().nonnegative(),
  transactionId: z.string().min(1),
  concept: z.string().default(''),
  numRef: z.string().optional(),
  metadata: metadata.optional(),
});

const paymentEvent = z.discriminatedUnion('type', [
  base.extend({ type: z.literal('codi.pn.payment_received') }),
  base.extend({
    type: z.literal('codi.qr.payment_received'),
    codiQrId: z.string().min(1),
  }),
]);

/**
 * Reads one Pey payment webhook.
 *
 * Returns null for event types Relay does not process and for payloads that
 * do not carry enough data to correlate a charge, so the route can
 * acknowledge them without retrying forever.
 */
export function parsePeyWebhook(body: unknown): PeyPaymentEvent | null {
  const parsed = paymentEvent.safeParse(body);

  if (!parsed.success) {
    return null;
  }

  const event = parsed.data;
  const datePaid = new Date(event.datePaid * 1000);

  if (Number.isNaN(datePaid.getTime())) {
    return null;
  }

  const safeMetadata: Record<string, string> = {};

  if (event.metadata?.description) {
    safeMetadata.description = event.metadata.description;
  }

  if (event.metadata?.numRef) {
    safeMetadata.numRef = event.metadata.numRef;
  }

  const payload: Record<string, unknown> = {
    type: event.type,
    transactionId: event.transactionId,
    amountCents: pesosToCents(event.amount),
    datePaid: datePaid.toISOString(),
    concept: event.concept,
  };

  if (event.numRef) {
    payload.numRef = event.numRef;
  }

  if (event.type === 'codi.qr.payment_received') {
    payload.codiQrId = event.codiQrId;
  }

  if (Object.keys(safeMetadata).length > 0) {
    payload.metadata = safeMetadata;
  }

  return {
    type: event.type,
    transactionId: event.transactionId,
    amountCents: pesosToCents(event.amount),
    datePaid,
    concept: event.concept,
    ...(event.type === 'codi.qr.payment_received' ? { codiQrId: event.codiQrId } : {}),
    payload,
  };
}
