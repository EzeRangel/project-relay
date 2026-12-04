import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { chargeDrafts } from '../../db/schema';

export type ChargeDraft = InferSelectModel<typeof chargeDrafts>;
export type NewChargeDraft = InferInsertModel<typeof chargeDrafts>;
export type ChargeDraftStatus = ChargeDraft['status'];

export interface IChargeDraftRepository {
  create(data: NewChargeDraft): Promise<ChargeDraft>;
  findById(id: number): Promise<ChargeDraft | null>;
  /** The open draft an owner could still confirm, if any. */
  findPendingByCommitment(commitmentId: number): Promise<ChargeDraft | null>;
  updateStatus(
    id: number,
    status: ChargeDraftStatus,
    confirmedByMessageId?: string | null
  ): Promise<ChargeDraft>;
}
