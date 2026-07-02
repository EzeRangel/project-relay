import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { messages } from '../../db/schema';

export type Message = InferSelectModel<typeof messages>;
export type NewMessage = InferInsertModel<typeof messages>;

export interface IMessageRepository {
  create(data: NewMessage): Promise<Message>;
  findByConversationId(conversationId: number): Promise<Message[]>;
  findByWhatsappMessageId(whatsappMessageId: string): Promise<Message | null>;
}
