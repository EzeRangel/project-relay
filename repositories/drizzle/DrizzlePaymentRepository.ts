import { desc, eq, sql } from 'drizzle-orm';
import { charges, payments } from '../../db/schema';
import {
  IPaymentRepository,
  Payment,
  NewPayment,
  PaymentResult,
} from '../interfaces/IPaymentRepository';

export class DrizzlePaymentRepository implements IPaymentRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async createIfAbsent(data: NewPayment): Promise<PaymentResult> {
    const inserted = await this.db
      .insert(payments)
      .values(data)
      .onConflictDoNothing({ target: payments.transactionId })
      .returning();

    if (inserted.length > 0) {
      return { payment: inserted[0], created: true };
    }

    const existing = await this.db
      .select()
      .from(payments)
      .where(eq(payments.transactionId, data.transactionId))
      .limit(1);

    return { payment: existing[0], created: false };
  }

  async findByChargeId(chargeId: number): Promise<Payment[]> {
    return await this.db
      .select()
      .from(payments)
      .where(eq(payments.chargeId, chargeId))
      .orderBy(desc(payments.datePaid));
  }

  async sumByCommitment(commitmentId: number): Promise<number> {
    const result = await this.db
      .select({ total: sql<string | null>`sum(${payments.amountCents})` })
      .from(payments)
      .innerJoin(charges, eq(payments.chargeId, charges.id))
      .where(eq(charges.commitmentId, commitmentId));

    return Number(result[0]?.total ?? 0);
  }

  async listRecent(limit: number): Promise<Payment[]> {
    return await this.db
      .select()
      .from(payments)
      .orderBy(desc(payments.datePaid))
      .limit(limit);
  }
}
