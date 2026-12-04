import { describe, it, expect, beforeAll, beforeEach, vi, type Mock } from 'vitest';
import { neonTesting } from '../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { WhatsAppService } from './WhatsAppService';
import type { MessageSender, OwnerAgent } from './WhatsAppService';
import { DrizzleConversationRepository } from '../repositories/drizzle/DrizzleConversationRepository';
import { DrizzleCustomerRepository } from '../repositories/drizzle/DrizzleCustomerRepository';
import { DrizzleMessageRepository } from '../repositories/drizzle/DrizzleMessageRepository';
import { businesses, conversations, customers, messages } from '../db/schema';
import type { KapsoInboundMessage } from '../lib/kapso/webhook';

neonTesting();

const OWNER_PHONE = '526674794283';

function inbound(overrides: Partial<KapsoInboundMessage> = {}): KapsoInboundMessage {
  return {
    messageId: 'wamid.test.1',
    from: OWNER_PHONE,
    text: 'Cóbrale el anticipo a Ana',
    type: 'text',
    timestamp: 1796418213,
    isNewConversation: false,
    ...overrides,
  };
}

describe('WhatsAppService Integration Tests', () => {
  let dbClient: ReturnType<typeof drizzle>;
  let businessId: number;
  let messenger: { sendText: Mock<MessageSender['sendText']> };
  let agent: { respond: Mock<OwnerAgent['respond']> };
  let service: WhatsAppService;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });

    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'WhatsApp Test Salon' })
      .returning();
    businessId = business.id;
  });

  beforeEach(async () => {
    await dbClient.delete(messages);
    await dbClient.delete(conversations);
    await dbClient.delete(customers);

    let replies = 0;
    messenger = {
      sendText: vi.fn<MessageSender['sendText']>(),
    };
    messenger.sendText.mockImplementation(async () => ({ messageId: `wamid.reply.${++replies}` }));
    agent = { respond: vi.fn<OwnerAgent['respond']>() };
    agent.respond.mockResolvedValue('Entendido. ¿Confirmas el anticipo de $150?');

    service = new WhatsAppService({
      businessId,
      ownerPhone: OWNER_PHONE,
      conversationRepository: new DrizzleConversationRepository(dbClient),
      customerRepository: new DrizzleCustomerRepository(dbClient),
      messageRepository: new DrizzleMessageRepository(dbClient),
      messenger,
      agent,
      log: () => {},
    });
  });

  it('replies to the owner and persists both messages', async () => {
    const result = await service.handleInbound(inbound());

    expect(result).toMatchObject({ status: 'replied' });
    expect(messenger.sendText).toHaveBeenCalledWith(OWNER_PHONE, 'Entendido. ¿Confirmas el anticipo de $150?');

    const stored = await dbClient.select().from(messages);
    expect(stored).toHaveLength(2);
    expect(stored.map((m) => m.senderType).sort()).toEqual(['bot', 'customer']);
    expect(stored.find((m) => m.senderType === 'customer')?.content).toBe(
      'Cóbrale el anticipo a Ana'
    );
    expect(stored.find((m) => m.senderType === 'bot')?.whatsappMessageId).toBe(
      'wamid.reply.1'
    );
  });

  it('creates the customer and the conversation on first contact', async () => {
    await service.handleInbound(inbound());

    const [customer] = await dbClient.select().from(customers);
    expect(customer.phone).toBe(OWNER_PHONE);

    const [conversation] = await dbClient.select().from(conversations);
    expect(conversation.customerId).toBe(customer.id);
    expect(conversation.status).toBe('active');
  });

  it('reuses the conversation on the next message', async () => {
    await service.handleInbound(inbound({ messageId: 'wamid.test.1' }));
    await service.handleInbound(inbound({ messageId: 'wamid.test.2', text: 'Sí' }));

    const storedConversations = await dbClient.select().from(conversations);
    expect(storedConversations).toHaveLength(1);

    const storedMessages = await dbClient.select().from(messages);
    expect(storedMessages).toHaveLength(4);
  });

  it('ignores a sender that is not the owner', async () => {
    const result = await service.handleInbound(
      inbound({ from: '5215512345678', messageId: 'wamid.stranger' })
    );

    expect(result).toEqual({ status: 'ignored', reason: 'sender_not_allowed' });
    expect(messenger.sendText).not.toHaveBeenCalled();
    expect(await dbClient.select().from(messages)).toHaveLength(0);
    expect(await dbClient.select().from(customers)).toHaveLength(0);
  });

  it('accepts the owner number with or without a country code', async () => {
    const result = await service.handleInbound(
      inbound({ from: '6674794283', messageId: 'wamid.without.country' })
    );

    expect(result.status).toBe('replied');
  });

  it('does not answer the same WhatsApp message twice', async () => {
    const first = await service.handleInbound(inbound());
    const duplicate = await service.handleInbound(inbound());

    expect(first.status).toBe('replied');
    expect(duplicate).toEqual({ status: 'duplicate', messageId: 'wamid.test.1' });
    expect(messenger.sendText).toHaveBeenCalledTimes(1);

    const stored = await dbClient.select().from(messages);
    expect(stored).toHaveLength(2);
  });

  it('keeps the inbound message when the reply cannot be delivered', async () => {
    messenger.sendText.mockRejectedValue(new Error('sandbox session expired'));

    const result = await service.handleInbound(inbound());

    expect(result).toMatchObject({ status: 'reply_failed' });

    const stored = await dbClient.select().from(messages);
    expect(stored).toHaveLength(1);
    expect(stored[0].senderType).toBe('customer');
  });

  it('tells the agent who is writing and what they said', async () => {
    await service.handleInbound(inbound({ text: 'Cóbrale el resto a Brenda' }));

    const stored = await new DrizzleMessageRepository(dbClient).findByWhatsappMessageId('wamid.test.1');

    expect(agent.respond).toHaveBeenCalledWith({
      businessId,
      phone: OWNER_PHONE,
      text: 'Cóbrale el resto a Brenda',
      messageId: 'wamid.test.1',
      receivedAt: stored!.createdAt,
      conversationId: stored!.conversationId,
    });
  });
});
