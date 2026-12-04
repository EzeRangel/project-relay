import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { webhookEvents } from '../../db/schema';

export type WebhookEvent = InferSelectModel<typeof webhookEvents>;
export type NewWebhookEvent = InferInsertModel<typeof webhookEvents>;

export interface IWebhookEventRepository {
  /**
   * Records a delivery exactly once. Returns false when the id was already
   * seen, which is how duplicate deliveries are ignored.
   */
  createIfAbsent(data: NewWebhookEvent): Promise<boolean>;
  findById(webhookId: string): Promise<WebhookEvent | null>;
}
