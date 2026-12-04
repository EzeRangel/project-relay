import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { payments } from '../../db/schema';

export type Payment = InferSelectModel<typeof payments>;
export type NewPayment = InferInsertModel<typeof payments>;

export interface PaymentResult {
  payment: Payment;
  /** False when the transaction had already been recorded. */
  created: boolean;
}

export interface IPaymentRepository {
  /**
   * Records a payment exactly once. Pey may deliver the same transaction
   * twice (webhook plus polling), so `transactionId` is the idempotency key.
   */
  createIfAbsent(data: NewPayment): Promise<PaymentResult>;
  findByChargeId(chargeId: number): Promise<Payment[]>;
  /** Total collected for a commitment, in cents. */
  sumByCommitment(commitmentId: number): Promise<number>;
  listRecent(limit: number): Promise<Payment[]>;
}
