import { and, desc, eq } from 'drizzle-orm';
import { chargeDrafts } from '../../db/schema';
import {
  IChargeDraftRepository,
  ChargeDraft,
  NewChargeDraft,
  ChargeDraftStatus,
} from '../interfaces/IChargeDraftRepository';

export class DrizzleChargeDraftRepository implements IChargeDraftRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async create(data: NewChargeDraft): Promise<ChargeDraft> {
    const result = await this.db.insert(chargeDrafts).values(data).returning();
    return result[0];
  }

  async findById(id: number): Promise<ChargeDraft | null> {
    const result = await this.db
      .select()
      .from(chargeDrafts)
      .where(eq(chargeDrafts.id, id))
      .limit(1);
    return result[0] ?? null;
  }

  async findByIdForUpdate(id: number): Promise<ChargeDraft | null> {
    const result = await this.db
      .select()
      .from(chargeDrafts)
      .where(eq(chargeDrafts.id, id))
      .limit(1)
      .for('update');
    return result[0] ?? null;
  }

  async findPendingByCommitment(commitmentId: number): Promise<ChargeDraft | null> {
    const result = await this.db
      .select()
      .from(chargeDrafts)
      .where(
        and(eq(chargeDrafts.commitmentId, commitmentId), eq(chargeDrafts.status, 'pending_owner'))
      )
      .orderBy(desc(chargeDrafts.id))
      .limit(1);
    return result[0] ?? null;
  }

  async findLatestByCommitment(commitmentId: number): Promise<ChargeDraft | null> {
    const result = await this.db
      .select()
      .from(chargeDrafts)
      .where(eq(chargeDrafts.commitmentId, commitmentId))
      .orderBy(desc(chargeDrafts.id))
      .limit(1);
    return result[0] ?? null;
  }

  async updateStatus(
    id: number,
    status: ChargeDraftStatus,
    confirmedByMessageId?: string | null
  ): Promise<ChargeDraft> {
    const result = await this.db
      .update(chargeDrafts)
      .set({
        status,
        updatedAt: new Date(),
        ...(confirmedByMessageId !== undefined
          ? { confirmedByMessageId: confirmedByMessageId }
          : {}),
      })
      .where(eq(chargeDrafts.id, id))
      .returning();
    return result[0];
  }
}
