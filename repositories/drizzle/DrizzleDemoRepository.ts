import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { charges, commitments, conversations, customers, messages, payments } from '../../db/schema';
import { lastTenDigits } from '../../lib/phone';
import type {
  DemoChargeRow,
  DemoMessageRow,
  DemoPaymentRow,
  DemoResetResult,
  IDemoRepository,
} from '../interfaces/IDemoRepository';

/**
 * The Drizzle client or a transaction. Untyped like the other repositories,
 * which accept both the app's schema-aware client and the bare test client.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export class DrizzleDemoRepository implements IDemoRepository {
  private readonly db: Db;

  constructor(dbClient: Db) {
    this.db = dbClient;
  }

  async listCommitments(businessId: number, limit: number) {
    return await this.db
      .select()
      .from(commitments)
      .where(eq(commitments.businessId, businessId))
      .orderBy(desc(commitments.id))
      .limit(limit);
  }

  async listOwnerMessages(
    businessId: number,
    ownerPhone: string,
    limit: number
  ): Promise<DemoMessageRow[]> {
    const rows: DemoMessageRow[] = await this.db
      .select({
        id: messages.id,
        senderType: messages.senderType,
        content: messages.content,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(inArray(messages.conversationId, this.ownerConversationIds(businessId, ownerPhone)))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit);

    return rows.reverse();
  }

  async listRecentCharges(businessId: number, limit: number): Promise<DemoChargeRow[]> {
    return await this.db
      .select({
        id: charges.id,
        method: charges.method,
        status: charges.status,
        amountCents: charges.amountCents,
        chargedAmountCents: charges.chargedAmountCents,
        concept: charges.concept,
        commitmentId: charges.commitmentId,
        createdAt: charges.createdAt,
        clientName: commitments.clientName,
      })
      .from(charges)
      .leftJoin(commitments, eq(charges.commitmentId, commitments.id))
      .where(this.ofBusiness(businessId))
      .orderBy(desc(charges.createdAt), desc(charges.id))
      .limit(limit);
  }

  async listRecentPayments(businessId: number, limit: number): Promise<DemoPaymentRow[]> {
    return await this.db
      .select({
        id: payments.id,
        chargeId: payments.chargeId,
        amountCents: payments.amountCents,
        datePaid: payments.datePaid,
        source: payments.source,
        createdAt: payments.createdAt,
        method: charges.method,
        concept: charges.concept,
        commitmentId: charges.commitmentId,
        clientName: commitments.clientName,
      })
      .from(payments)
      .innerJoin(charges, eq(payments.chargeId, charges.id))
      .leftJoin(commitments, eq(charges.commitmentId, commitments.id))
      .where(this.ofBusiness(businessId))
      .orderBy(desc(payments.datePaid), desc(payments.id))
      .limit(limit);
  }

  async reset(businessId: number, ownerPhone: string): Promise<DemoResetResult> {
    return await this.db.transaction(async (tx: Db) => {
      const orphanCharges = tx
        .select({ id: charges.id })
        .from(charges)
        .where(isNull(charges.commitmentId));

      const businessCharges = tx
        .select({ id: charges.id })
        .from(charges)
        .innerJoin(commitments, eq(charges.commitmentId, commitments.id))
        .where(eq(commitments.businessId, businessId));

      const deletedPayments = await tx
        .delete(payments)
        .where(
          or(inArray(payments.chargeId, orphanCharges), inArray(payments.chargeId, businessCharges))
        )
        .returning({ id: payments.id });

      // Drafts and charges go with their commitment (ON DELETE CASCADE).
      const deletedCommitments = await tx
        .delete(commitments)
        .where(eq(commitments.businessId, businessId))
        .returning({ id: commitments.id });

      const deletedMessages = await tx
        .delete(messages)
        .where(inArray(messages.conversationId, this.ownerConversationIds(businessId, ownerPhone, tx)))
        .returning({ id: messages.id });

      return {
        commitments: deletedCommitments.length,
        payments: deletedPayments.length,
        messages: deletedMessages.length,
      };
    });
  }

  /** Charges of the business, plus those without a commitment (the demo QR). */
  private ofBusiness(businessId: number) {
    return or(isNull(charges.commitmentId), eq(commitments.businessId, businessId));
  }

  /** WhatsApp may store the owner as `521…` or `52…`: match the last ten digits. */
  private ownerConversationIds(businessId: number, ownerPhone: string, db: Db = this.db) {
    return db
      .select({ id: conversations.id })
      .from(conversations)
      .innerJoin(customers, eq(conversations.customerId, customers.id))
      .where(
        and(
          eq(conversations.businessId, businessId),
          sql`right(${customers.phone}, 10) = ${lastTenDigits(ownerPhone)}`
        )
      );
  }
}
