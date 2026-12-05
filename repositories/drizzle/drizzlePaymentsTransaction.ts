import type { PaymentsTransaction } from '../interfaces/IPaymentsTransaction';
import { DrizzleChargeRepository } from './DrizzleChargeRepository';
import { DrizzleCommitmentRepository } from './DrizzleCommitmentRepository';
import { DrizzlePaymentRepository } from './DrizzlePaymentRepository';
import { DrizzleWebhookEventRepository } from './DrizzleWebhookEventRepository';

/**
 * A `PaymentsTransaction` backed by a Drizzle transaction.
 *
 * Payment recording locks the commitment row, so a webhook and polling
 * delivering two payments at once cannot overwrite each other's balance.
 */
export function drizzlePaymentsTransaction(dbClient: any): PaymentsTransaction {
  return (work) =>
    dbClient.transaction((tx: any) =>
      work({
        commitments: new DrizzleCommitmentRepository(tx),
        charges: new DrizzleChargeRepository(tx),
        payments: new DrizzlePaymentRepository(tx),
        webhookEvents: new DrizzleWebhookEventRepository(tx),
      })
    );
}
