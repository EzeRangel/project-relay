import { and, desc, eq } from 'drizzle-orm';
import { commitments } from '../../db/schema';
import {
  ICommitmentRepository,
  Commitment,
  NewCommitment,
  CommitmentStatus,
} from '../interfaces/ICommitmentRepository';

export class DrizzleCommitmentRepository implements ICommitmentRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async create(data: NewCommitment): Promise<Commitment> {
    const result = await this.db.insert(commitments).values(data).returning();
    return result[0];
  }

  async findById(id: number): Promise<Commitment | null> {
    const result = await this.db.select().from(commitments).where(eq(commitments.id, id)).limit(1);
    return result[0] ?? null;
  }

  async findByIdForUpdate(id: number): Promise<Commitment | null> {
    const result = await this.db
      .select()
      .from(commitments)
      .where(eq(commitments.id, id))
      .for('update')
      .limit(1);
    return result[0] ?? null;
  }

  async findByBusinessId(businessId: number): Promise<Commitment[]> {
    return await this.db
      .select()
      .from(commitments)
      .where(eq(commitments.businessId, businessId))
      .orderBy(desc(commitments.scheduledAt));
  }

  async updateStatus(id: number, status: CommitmentStatus): Promise<Commitment> {
    const result = await this.db
      .update(commitments)
      .set({ status, updatedAt: new Date() })
      .where(eq(commitments.id, id))
      .returning();
    return result[0];
  }

  async transitionStatus(
    id: number,
    from: CommitmentStatus,
    to: CommitmentStatus
  ): Promise<Commitment | null> {
    const result = await this.db
      .update(commitments)
      .set({ status: to, updatedAt: new Date() })
      .where(and(eq(commitments.id, id), eq(commitments.status, from)))
      .returning();
    return result[0] ?? null;
  }

  async updatePaidAmount(id: number, paidAmountCents: number): Promise<Commitment> {
    const result = await this.db
      .update(commitments)
      .set({ paidAmountCents, updatedAt: new Date() })
      .where(eq(commitments.id, id))
      .returning();
    return result[0];
  }

  async deleteByBusinessId(businessId: number): Promise<number> {
    const result = await this.db
      .delete(commitments)
      .where(eq(commitments.businessId, businessId))
      .returning({ id: commitments.id });
    return result.length;
  }
}
