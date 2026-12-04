import { eq } from 'drizzle-orm';
import { webhookEvents } from '../../db/schema';
import {
  IWebhookEventRepository,
  WebhookEvent,
  NewWebhookEvent,
} from '../interfaces/IWebhookEventRepository';

export class DrizzleWebhookEventRepository implements IWebhookEventRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async createIfAbsent(data: NewWebhookEvent): Promise<boolean> {
    const inserted = await this.db
      .insert(webhookEvents)
      .values(data)
      .onConflictDoNothing({ target: webhookEvents.webhookId })
      .returning({ webhookId: webhookEvents.webhookId });

    return inserted.length > 0;
  }

  async findById(webhookId: string): Promise<WebhookEvent | null> {
    const result = await this.db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.webhookId, webhookId))
      .limit(1);
    return result[0] ?? null;
  }
}
