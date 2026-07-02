import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleMessageRepository } from './DrizzleMessageRepository';
import { DrizzleConversationRepository } from './DrizzleConversationRepository';
import { businesses, customers } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzleMessageRepository Integration Tests', () => {
  let dbClient: any;
  let messageRepo: DrizzleMessageRepository;
  let convRepo: DrizzleConversationRepository;
  let testBusinessId: number;
  let testCustomerId: number;
  let testConversationId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    messageRepo = new DrizzleMessageRepository(dbClient);
    convRepo = new DrizzleConversationRepository(dbClient);

    // Fetch the seeded business
    const businessList = await dbClient.select().from(businesses).limit(1);
    if (businessList.length === 0) {
      const [inserted] = await dbClient.insert(businesses).values({
        name: 'Test Salon',
        timezone: 'America/Mazatlan',
      }).returning();
      testBusinessId = inserted.id;
    } else {
      testBusinessId = businessList[0].id;
    }

    // Insert a test customer
    const [customer] = await dbClient.insert(customers).values({
      businessId: testBusinessId,
      name: 'Test Customer Msg',
      phone: '+526691112223',
    }).returning();
    testCustomerId = customer.id;

    // Create a conversation
    const conversation = await convRepo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      currentState: 'START',
      status: 'active',
    });
    testConversationId = conversation.id;
  });

  it('should create messages and find them by conversation id', async () => {
    const msg1 = await messageRepo.create({
      conversationId: testConversationId,
      senderType: 'customer',
      content: 'Hello',
      whatsappMessageId: 'wa_msg_1',
    });

    expect(msg1.id).toBeDefined();
    expect(msg1.content).toBe('Hello');

    const msg2 = await messageRepo.create({
      conversationId: testConversationId,
      senderType: 'bot',
      content: 'Hi, how can I help you?',
      whatsappMessageId: 'wa_msg_2',
    });

    const list = await messageRepo.findByConversationId(testConversationId);
    expect(list.length).toBe(2);
    expect(list[0].senderType).toBe('customer');
    expect(list[1].senderType).toBe('bot');
  });

  it('should find message by whatsapp message id', async () => {
    const uniqueWaId = `wa_msg_unique_${Date.now()}`;
    await messageRepo.create({
      conversationId: testConversationId,
      senderType: 'customer',
      content: 'Find me',
      whatsappMessageId: uniqueWaId,
    });

    const found = await messageRepo.findByWhatsappMessageId(uniqueWaId);
    expect(found).not.toBeNull();
    expect(found!.content).toBe('Find me');

    const notFound = await messageRepo.findByWhatsappMessageId('non_existent');
    expect(notFound).toBeNull();
  });
});
