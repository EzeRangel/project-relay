import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { chargeDrafts } from '../../db/schema';

export type ChargeDraft = InferSelectModel<typeof chargeDrafts>;
export type NewChargeDraft = InferInsertModel<typeof chargeDrafts>;
export type ChargeDraftStatus = ChargeDraft['status'];

export interface IChargeDraftRepository {
  create(data: NewChargeDraft): Promise<ChargeDraft>;
  findById(id: number): Promise<ChargeDraft | null>;
  /**
   * Reads the draft with `SELECT … FOR UPDATE`. Only meaningful inside a
   * transaction: a second caller blocks until the first commits, then sees
   * the status the first one wrote.
   */
  findByIdForUpdate(id: number): Promise<ChargeDraft | null>;
  /** The open draft an owner could still confirm, if any. */
  findPendingByCommitment(commitmentId: number): Promise<ChargeDraft | null>;
  /** The most recent draft for a commitment, whatever its status. */
  findLatestByCommitment(commitmentId: number): Promise<ChargeDraft | null>;
  updateStatus(
    id: number,
    status: ChargeDraftStatus,
    confirmedByMessageId?: string | null
  ): Promise<ChargeDraft>;
}
