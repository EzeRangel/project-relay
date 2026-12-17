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
import { KapsoError } from '../lib/kapso/client';
import { phoneTag } from '../lib/log';
import type { KapsoInboundMessage } from '../lib/kapso/webhook';
import type { ClientConfirmation, ClientNotifyResult } from '../lib/notifications/clientNotifier';

neonTesting();

const OWNER_PHONE = '525550109876';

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

  it('accepts the owner in both WhatsApp forms, 52 and legacy 521', async () => {
    const legacy = await service.handleInbound(
      inbound({ from: '5215550109876', messageId: 'wamid.legacy.521' })
    );

    expect(legacy.status).toBe('replied');
  });

  it.each([
    ['another country with the same last ten digits', '915550109876'],
    ['a bare ten-digit sender, which is not a Mexican WhatsApp id', '5550109876'],
  ])('ignores %s', async (_label, from) => {
    const result = await service.handleInbound(inbound({ from, messageId: `wamid.${from}` }));

    expect(result).toEqual({ status: 'ignored', reason: 'sender_not_allowed' });
    expect(messenger.sendText).not.toHaveBeenCalled();
    expect(await dbClient.select().from(messages)).toHaveLength(0);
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

    expect(agent.respond).toHaveBeenCalledWith(
      {
        businessId,
        phone: OWNER_PHONE,
        text: 'Cóbrale el resto a Brenda',
        messageId: 'wamid.test.1',
        receivedAt: stored!.createdAt,
        conversationId: stored!.conversationId,
      },
      undefined
    );
  });

  describe('client notices', () => {
    const notice: ClientConfirmation = {
      kind: 'appointment',
      commitment: {
        id: 7,
        clientName: 'Lucía Pérez',
        clientPhone: '6697654321',
        service: 'Pedicure',
        scheduledAt: new Date(Date.UTC(2026, 11, 8, 11, 0)),
      },
    };
    let calls: string[];
    let notifyClient: Mock<(input: ClientConfirmation) => Promise<ClientNotifyResult>>;

    function buildWithNotifier(
      overrides: Partial<ConstructorParameters<typeof WhatsAppService>[0]> = {}
    ) {
      return new WhatsAppService({
        businessId,
        ownerPhone: OWNER_PHONE,
        conversationRepository: new DrizzleConversationRepository(dbClient),
        customerRepository: new DrizzleCustomerRepository(dbClient),
        messageRepository: new DrizzleMessageRepository(dbClient),
        messenger,
        agent,
        notifyClient,
        log: () => {},
        ...overrides,
      });
    }

    beforeEach(() => {
      calls = [];
      let replies = 0;
      messenger.sendText.mockImplementation(async (_to, body) => {
        calls.push(`owner:${body}`);
        return { messageId: `wamid.reply.${++replies}` };
      });
      notifyClient = vi.fn(async () => {
        calls.push('client');
        return { status: 'sent', messageId: 'wamid.client' } as const;
      });
      agent.respond.mockImplementation(async (_input, hooks) => {
        hooks?.onClientNotice?.(notice);
        return 'Anoté: Lucía Pérez. La cita queda apartada.';
      });
    });

    it('sends the owner reply first and the client notice second', async () => {
      const result = await buildWithNotifier().handleInbound(inbound());

      expect(result).toMatchObject({ status: 'replied' });
      expect(calls).toEqual(['owner:Anoté: Lucía Pérez. La cita queda apartada.', 'client']);
      expect(notifyClient).toHaveBeenCalledWith(notice);
    });

    it('sends a separate warning to the owner after the reply when the notice fails', async () => {
      notifyClient.mockImplementation(async () => {
        calls.push('client');
        return { status: 'failed', error: 'send_failed', code: 131047 } as const;
      });

      await buildWithNotifier().handleInbound(inbound());

      expect(calls).toEqual([
        'owner:Anoté: Lucía Pérez. La cita queda apartada.',
        'client',
        'owner:No pude avisarle a Lucía Pérez por WhatsApp.',
      ]);
      expect(messenger.sendText).toHaveBeenLastCalledWith(
        OWNER_PHONE,
        'No pude avisarle a Lucía Pérez por WhatsApp.'
      );
    });

    it('warns about an invalid destination', async () => {
      notifyClient.mockResolvedValue({ status: 'failed', error: 'invalid_phone' });

      await buildWithNotifier().handleInbound(inbound());

      expect(messenger.sendText).toHaveBeenLastCalledWith(
        OWNER_PHONE,
        'No tengo un teléfono válido de Lucía Pérez, no pude avisarle.'
      );
    });

    it('treats a throwing notifier as a failed notice', async () => {
      notifyClient.mockRejectedValue(new Error('unexpected'));

      const result = await buildWithNotifier().handleInbound(inbound());

      expect(result).toMatchObject({ status: 'replied' });
      expect(messenger.sendText).toHaveBeenLastCalledWith(
        OWNER_PHONE,
        'No pude avisarle a Lucía Pérez por WhatsApp.'
      );
    });

    it('does not notify the client when the owner reply could not be sent', async () => {
      messenger.sendText.mockRejectedValue(new Error('Kapso down'));

      const result = await buildWithNotifier().handleInbound(inbound());

      expect(result).toMatchObject({ status: 'reply_failed' });
      expect(notifyClient).not.toHaveBeenCalled();
    });

    it('logs only status and code when the owner cannot be reached', async () => {
      const failure = { error: 'send_failed', httpStatus: 400, code: 131047 };
      const rejection = new KapsoError(
        `Re-engagement message to ${OWNER_PHONE}: window closed`,
        400,
        131047
      );

      const replyLog = vi.fn();
      messenger.sendText.mockRejectedValueOnce(rejection);
      const result = await buildWithNotifier({ log: replyLog }).handleInbound(inbound());

      expect(result).toEqual({ status: 'reply_failed', ...failure });
      expect(replyLog).toHaveBeenCalledWith('whatsapp.reply.failed', {
        phoneTag: phoneTag(OWNER_PHONE),
        ...failure,
      });

      // The reply goes out, the client notice fails and so does the warning.
      const warningLog = vi.fn();
      notifyClient.mockResolvedValueOnce({ status: 'failed', error: 'send_failed' });
      messenger.sendText
        .mockResolvedValueOnce({ messageId: 'wamid.reply.ok' })
        .mockRejectedValueOnce(rejection);
      await buildWithNotifier({ log: warningLog }).handleInbound(
        inbound({ messageId: 'wamid.test.2' })
      );

      expect(warningLog).toHaveBeenCalledWith('client.notify.warning_failed', {
        commitmentId: notice.commitment.id,
        ...failure,
      });
    });

    it('skips and logs the notice when the agent returns an empty reply', async () => {
      const log = vi.fn();
      agent.respond.mockImplementation(async (_input, hooks) => {
        hooks?.onClientNotice?.(notice);
        return '';
      });

      const result = await buildWithNotifier({ log }).handleInbound(inbound());

      expect(result).toMatchObject({ status: 'replied', reply: '' });
      expect(notifyClient).not.toHaveBeenCalled();
      expect(messenger.sendText).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledWith('client.notify.skipped', { reason: 'empty_reply', count: 1 });
    });

    it('still sends the notice when storing the owner reply fails', async () => {
      const log = vi.fn();
      const messageRepository = new DrizzleMessageRepository(dbClient);
      const create = messageRepository.create.bind(messageRepository);
      vi.spyOn(messageRepository, 'create').mockImplementation(async (input) => {
        if (input.senderType === 'bot') throw new Error('db down');
        return create(input);
      });

      const result = await buildWithNotifier({ log, messageRepository }).handleInbound(inbound());

      expect(result).toMatchObject({ status: 'replied' });
      expect(calls).toEqual(['owner:Anoté: Lucía Pérez. La cita queda apartada.', 'client']);
      expect(log).toHaveBeenCalledWith(
        'whatsapp.reply.store_failed',
        expect.objectContaining({ error: 'db down' })
      );
    });

    it('sends nothing to the client when no notice was registered', async () => {
      agent.respond.mockResolvedValue('¿Le mando el cobro del anticipo ($150)? Responde SÍ.');

      await buildWithNotifier().handleInbound(inbound());

      expect(notifyClient).not.toHaveBeenCalled();
      expect(messenger.sendText).toHaveBeenCalledTimes(1);
    });

    it('passes no hooks to the agent when no notifier is configured', async () => {
      await service.handleInbound(inbound());

      expect(agent.respond.mock.calls[0][1]).toBeUndefined();
      expect(messenger.sendText).toHaveBeenCalledTimes(1);
    });
  });
});
