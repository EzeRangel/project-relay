import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { conversations } from '../../db/schema';

export type Conversation = InferSelectModel<typeof conversations>;
export type NewConversation = InferInsertModel<typeof conversations>;

export interface IConversationRepository {
  findActiveByBusinessAndPhone(businessId: number, phone: string): Promise<Conversation | null>;
  create(data: NewConversation): Promise<Conversation>;
  updateState(id: number, state: string): Promise<Conversation>;
  updateStateData(id: number, data: any): Promise<Conversation>;
  close(id: number): Promise<Conversation>;
}
