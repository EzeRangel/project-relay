import type { IChargeRepository } from './IChargeRepository';
import type { ICommitmentRepository } from './ICommitmentRepository';
import type { IPaymentRepository } from './IPaymentRepository';
import type { IWebhookEventRepository } from './IWebhookEventRepository';

/** Repositories bound to one database transaction. */
export interface PaymentsRepositories {
  commitments: ICommitmentRepository;
  charges: IChargeRepository;
  payments: IPaymentRepository;
  webhookEvents: IWebhookEventRepository;
}

/**
 * Runs `work` in a single transaction: the webhook record, the payment, the
 * charge status and the commitment balance commit together, or not at all.
 */
export type PaymentsTransaction = <T>(
  work: (repos: PaymentsRepositories) => Promise<T>
) => Promise<T>;
