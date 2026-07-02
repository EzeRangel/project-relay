import { eq } from 'drizzle-orm';
import { messages } from '../../db/schema';
import { IMessageRepository, Message, NewMessage } from '../interfaces/IMessageRepository';

export class DrizzleMessageRepository implements IMessageRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async create(data: NewMessage): Promise<Message> {
    const result = await this.db
      .insert(messages)
      .values(data)
      .returning();
    return result[0];
  }

  async findByConversationId(conversationId: number): Promise<Message[]> {
    return await this.db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId));
  }

  async findByWhatsappMessageId(whatsappMessageId: string): Promise<Message | null> {
    const result = await this.db
      .select()
      .from(messages)
      .where(eq(messages.whatsappMessageId, whatsappMessageId))
      .limit(1);
    return result[0] || null;
  }
}
