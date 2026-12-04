import { and, desc, eq, isNull } from 'drizzle-orm';
import { charges } from '../../db/schema';
import {
  IChargeRepository,
  Charge,
  NewCharge,
  ChargeStatus,
} from '../interfaces/IChargeRepository';

export class DrizzleChargeRepository implements IChargeRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async create(data: NewCharge): Promise<Charge> {
    const result = await this.db.insert(charges).values(data).returning();
    return result[0];
  }

  async findById(id: number): Promise<Charge | null> {
    const result = await this.db.select().from(charges).where(eq(charges.id, id)).limit(1);
    return result[0] ?? null;
  }

  async findByPeyTransactionId(peyTransactionId: string): Promise<Charge | null> {
    const result = await this.db
      .select()
      .from(charges)
      .where(eq(charges.peyTransactionId, peyTransactionId))
      .limit(1);
    return result[0] ?? null;
  }

  async findByPeyChargeId(peyChargeId: string): Promise<Charge | null> {
    const result = await this.db
      .select()
      .from(charges)
      .where(eq(charges.peyChargeId, peyChargeId))
      .limit(1);
    return result[0] ?? null;
  }

  async findPending(): Promise<Charge[]> {
    return await this.db
      .select()
      .from(charges)
      .where(eq(charges.status, 'pending'))
      .orderBy(desc(charges.createdAt));
  }

  async findLatestByCommitment(commitmentId: number): Promise<Charge | null> {
    const result = await this.db
      .select()
      .from(charges)
      .where(eq(charges.commitmentId, commitmentId))
      .orderBy(desc(charges.id))
      .limit(1);
    return result[0] ?? null;
  }

  /**
   * The demo QR stays `pending` on purpose: it is payable until it expires,
   * and it never does, so a payment does not close it.
   */
  async findDemoQr(): Promise<Charge | null> {
    const result = await this.db
      .select()
      .from(charges)
      .where(and(isNull(charges.commitmentId), eq(charges.method, 'codi_qr')))
      .orderBy(desc(charges.id))
      .limit(1);
    return result[0] ?? null;
  }

  async updateStatus(id: number, status: ChargeStatus): Promise<Charge> {
    const result = await this.db
      .update(charges)
      .set({ status, updatedAt: new Date() })
      .where(eq(charges.id, id))
      .returning();
    return result[0];
  }
}
