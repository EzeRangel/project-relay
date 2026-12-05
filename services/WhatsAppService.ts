import type { IConversationRepository } from '../repositories/interfaces/IConversationRepository';
import type { ICustomerRepository } from '../repositories/interfaces/ICustomerRepository';
import type { IMessageRepository } from '../repositories/interfaces/IMessageRepository';
import type { KapsoInboundMessage } from '../lib/kapso/webhook';
import { samePhone } from '../lib/phone';
import { logEvent, phoneTag } from '../lib/log';

/** One inbound owner message, as the agent needs it. */
export interface OwnerAgentInput {
  businessId: number;
  phone: string;
  text: string;
  /** WhatsApp message id: what a charge confirmation records. */
  messageId: string;
  /** When the message was stored: a "SÍ" must be newer than its draft. */
  receivedAt: Date;
  conversationId: number;
}

/** Turns an owner message into the reply to send back. An empty reply sends nothing. */
export interface OwnerAgent {
  respond(input: OwnerAgentInput): Promise<string>;
}

/** The outbound half of the messaging provider. */
export interface MessageSender {
  sendText(to: string, body: string): Promise<{ messageId: string | null }>;
}

export type LogFn = (event: string, fields?: Record<string, unknown>) => void;

export interface WhatsAppServiceDeps {
  businessId: number;
  /** `DEMO_OWNER_PHONE`: the only sender allowed to use the agent. */
  ownerPhone: string;
  conversationRepository: IConversationRepository;
  customerRepository: ICustomerRepository;
  messageRepository: IMessageRepository;
  messenger: MessageSender;
  agent: OwnerAgent;
  log?: LogFn;
}

export type InboundResult =
  | { status: 'replied'; reply: string; degraded?: boolean }
  | { status: 'reply_failed'; error: string }
  | { status: 'ignored'; reason: 'sender_not_allowed' }
  | { status: 'duplicate'; messageId: string };

const FALLBACK_REPLY = 'No pude procesar tu mensaje. Intenta de nuevo.';

/**
 * Handles one inbound WhatsApp message from the owner.
 *
 * The route only verifies the signature and parses the payload; everything
 * that touches the database or the model lives here. A message is answered at
 * most once: the WhatsApp message id is the idempotency key.
 */
export class WhatsAppService {
  private readonly businessId: number;
  private readonly ownerPhone: string;
  private readonly conversationRepository: IConversationRepository;
  private readonly customerRepository: ICustomerRepository;
  private readonly messageRepository: IMessageRepository;
  private readonly messenger: MessageSender;
  private readonly agent: OwnerAgent;
  private readonly log: LogFn;

  constructor(deps: WhatsAppServiceDeps) {
    this.businessId = deps.businessId;
    this.ownerPhone = deps.ownerPhone;
    this.conversationRepository = deps.conversationRepository;
    this.customerRepository = deps.customerRepository;
    this.messageRepository = deps.messageRepository;
    this.messenger = deps.messenger;
    this.agent = deps.agent;
    this.log = deps.log ?? logEvent;
  }

  async handleInbound(message: KapsoInboundMessage): Promise<InboundResult> {
    const tag = phoneTag(message.from);

    if (!samePhone(message.from, this.ownerPhone)) {
      this.log('whatsapp.ignored', { phoneTag: tag, reason: 'sender_not_allowed' });
      return { status: 'ignored', reason: 'sender_not_allowed' };
    }

    const alreadyStored = await this.messageRepository.findByWhatsappMessageId(message.messageId);

    if (alreadyStored) {
      this.log('whatsapp.duplicate', { phoneTag: tag, messageId: message.messageId });
      return { status: 'duplicate', messageId: message.messageId };
    }

    const customer = await this.ensureCustomer(message.from);
    const conversation = await this.ensureConversation(customer.id, message.from);

    const stored = await this.messageRepository.create({
      conversationId: conversation.id,
      senderType: 'customer',
      content: message.text,
      whatsappMessageId: message.messageId,
    });

    this.log('whatsapp.inbound', {
      phoneTag: tag,
      messageId: message.messageId,
      conversationId: conversation.id,
      chars: message.text.length,
    });

    let reply: string;
    let degraded = false;

    try {
      reply = await this.agent.respond({
        businessId: this.businessId,
        phone: message.from,
        text: message.text,
        messageId: message.messageId,
        receivedAt: stored.createdAt,
        conversationId: conversation.id,
      });
    } catch (error) {
      degraded = true;
      this.log('whatsapp.agent.failed', { phoneTag: tag, error: errorMessage(error) });
      reply = FALLBACK_REPLY;
    }

    if (!reply) {
      this.log('whatsapp.reply.skipped', { phoneTag: tag, messageId: message.messageId });
      return { status: 'replied', reply };
    }

    let sentMessageId: string | null;

    try {
      const sent = await this.messenger.sendText(message.from, reply);
      sentMessageId = sent.messageId;
    } catch (error) {
      this.log('whatsapp.reply.failed', { phoneTag: tag, error: errorMessage(error) });
      return { status: 'reply_failed', error: errorMessage(error) };
    }

    if (sentMessageId) {
      const storedReply = await this.messageRepository.findByWhatsappMessageId(sentMessageId);

      if (!storedReply) {
        await this.messageRepository.create({
          conversationId: conversation.id,
          senderType: 'bot',
          content: reply,
          whatsappMessageId: sentMessageId,
        });
      }
    }

    this.log('whatsapp.reply', {
      phoneTag: tag,
      messageId: sentMessageId,
      chars: reply.length,
      degraded,
    });

    return degraded ? { status: 'replied', reply, degraded } : { status: 'replied', reply };
  }

  private async ensureCustomer(phone: string) {
    const existing = await this.customerRepository.findByPhone(this.businessId, phone);

    if (existing) {
      return existing;
    }

    return this.customerRepository.create({ businessId: this.businessId, phone });
  }

  private async ensureConversation(customerId: number, phone: string) {
    const existing = await this.conversationRepository.findActiveByBusinessAndPhone(
      this.businessId,
      phone
    );

    if (existing) {
      return existing;
    }

    return this.conversationRepository.create({
      businessId: this.businessId,
      customerId,
      currentState: 'START',
    });
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
