import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { commitments } from '../../db/schema';

export type Commitment = InferSelectModel<typeof commitments>;
export type NewCommitment = InferInsertModel<typeof commitments>;
export type CommitmentStatus = Commitment['status'];

export interface ICommitmentRepository {
  create(data: NewCommitment): Promise<Commitment>;
  findById(id: number): Promise<Commitment | null>;
  /** Locks the row for the rest of the transaction, so two payments queue. */
  findByIdForUpdate(id: number): Promise<Commitment | null>;
  findByBusinessId(businessId: number): Promise<Commitment[]>;
  updateStatus(id: number, status: CommitmentStatus): Promise<Commitment>;
  /**
   * Moves the commitment only if it is still in `from`, in one statement.
   * Null when it is not, so two concurrent callers cannot both succeed.
   */
  transitionStatus(
    id: number,
    from: CommitmentStatus,
    to: CommitmentStatus
  ): Promise<Commitment | null>;
  updatePaidAmount(id: number, paidAmountCents: number): Promise<Commitment>;
  deleteByBusinessId(businessId: number): Promise<number>;
}
