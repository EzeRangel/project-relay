import { eq, and } from 'drizzle-orm';
import { conversations, customers } from '../../db/schema';
import { IConversationRepository, Conversation, NewConversation } from '../interfaces/IConversationRepository';

export class DrizzleConversationRepository implements IConversationRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async findActiveByBusinessAndPhone(businessId: number, phone: string): Promise<Conversation | null> {
    const result = await this.db
      .select({
        id: conversations.id,
        businessId: conversations.businessId,
        customerId: conversations.customerId,
        currentState: conversations.currentState,
        stateData: conversations.stateData,
        status: conversations.status,
        createdAt: conversations.createdAt,
        updatedAt: conversations.updatedAt,
      })
      .from(conversations)
      .innerJoin(customers, eq(conversations.customerId, customers.id))
      .where(
        and(
          eq(conversations.businessId, businessId),
          eq(conversations.status, 'active'),
          eq(customers.phone, phone)
        )
      )
      .limit(1);

    return result[0] || null;
  }

  async create(data: NewConversation): Promise<Conversation> {
    const result = await this.db
      .insert(conversations)
      .values(data)
      .returning();
    return result[0];
  }

  async updateState(id: number, state: string): Promise<Conversation> {
    const result = await this.db
      .update(conversations)
      .set({
        currentState: state,
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, id))
      .returning();
    return result[0];
  }

  async updateStateData(id: number, data: any): Promise<Conversation> {
    const result = await this.db
      .update(conversations)
      .set({
        stateData: data,
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, id))
      .returning();
    return result[0];
  }

  async close(id: number): Promise<Conversation> {
    const result = await this.db
      .update(conversations)
      .set({
        status: 'closed',
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, id))
      .returning();
    return result[0];
  }
}
