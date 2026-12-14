import type { Charge } from './IChargeRepository';
import type { Commitment } from './ICommitmentRepository';
import type { Payment } from './IPaymentRepository';

/** A charge for the public timeline, with its client when it has one. */
export type DemoChargeRow = Pick<
  Charge,
  'id' | 'method' | 'status' | 'amountCents' | 'chargedAmountCents' | 'concept' | 'commitmentId' | 'createdAt'
> & { clientName: string | null };

/** A payment for the public feed, with what it paid. */
export type DemoPaymentRow = Pick<
  Payment,
  'id' | 'chargeId' | 'amountCents' | 'datePaid' | 'source' | 'createdAt'
> & {
  method: Charge['method'];
  concept: string;
  commitmentId: number | null;
  clientName: string | null;
};

export interface DemoResetResult {
  commitments: number;
  payments: number;
}

/**
 * Read projections and the reset behind the public demo. `businessId` is the
 * demo business. The demo QR has no commitment, so charges without one belong
 * to the demo too.
 */
export interface IDemoRepository {
  /** Newest first. */
  listCommitments(businessId: number, limit: number): Promise<Commitment[]>;
  /** Newest first. */
  listRecentCharges(businessId: number, limit: number): Promise<DemoChargeRow[]>;
  /** Newest first. */
  listRecentPayments(businessId: number, limit: number): Promise<DemoPaymentRow[]>;
  /**
   * Deletes the business's commitments (with their drafts, charges and
   * payments) and the payments against charges without a commitment, in one
   * transaction. Charges without a commitment (the demo QR) are kept: a QR
   * already printed must stay payable.
   */
  reset(businessId: number): Promise<DemoResetResult>;
}
