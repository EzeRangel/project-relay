import { DrizzleConversationRepository } from '../../../repositories/drizzle/DrizzleConversationRepository';
import { DrizzleMessageRepository } from '../../../repositories/drizzle/DrizzleMessageRepository';
import { DrizzleCustomerRepository } from '../../../repositories/drizzle/DrizzleCustomerRepository';
import { DrizzleServiceRepository } from '../../../repositories/drizzle/DrizzleServiceRepository';
import { DrizzleAppointmentRepository } from '../../../repositories/drizzle/DrizzleAppointmentRepository';
import { DrizzleBusinessScheduleRepository } from '../../../repositories/drizzle/DrizzleBusinessScheduleRepository';
import { DrizzleBusinessRepository } from '../../../repositories/drizzle/DrizzleBusinessRepository';
import { BookingService } from '../../../services/BookingService';
import { ButtonIntentParser } from '../../../services/conversation/IntentParser';
import { ConversationEngine, ProcessMessageResult } from '../../../services/conversation/ConversationEngine';

export class KapsoWebhookService {
  private engineInstance: ConversationEngine | null = null;

  private async getEngine(): Promise<ConversationEngine> {
    if (!this.engineInstance) {
      // Lazy load DB client to prevent top-level side effects (e.g. env checks) at import time
      const { db } = await import('../../../db');

      const conversationRepo = new DrizzleConversationRepository(db);
      const messageRepo = new DrizzleMessageRepository(db);
      const customerRepo = new DrizzleCustomerRepository(db);
      const serviceRepo = new DrizzleServiceRepository(db);
      const appointmentRepo = new DrizzleAppointmentRepository(db);
      const scheduleRepo = new DrizzleBusinessScheduleRepository(db);
      const businessRepo = new DrizzleBusinessRepository(db);

      const bookingService = new BookingService(
        customerRepo,
        serviceRepo,
        appointmentRepo,
        scheduleRepo,
        businessRepo
      );

      const intentParser = new ButtonIntentParser();
      this.engineInstance = new ConversationEngine(
        conversationRepo,
        messageRepo,
        serviceRepo,
        bookingService,
        intentParser
      );
    }
    return this.engineInstance;
  }

  async handleMessage(businessId: number, body: any): Promise<any> {
    const phone = body.phone || body.from;
    if (!phone) {
      throw new Error('Missing customer phone number');
    }

    // 1. Map Kapso webhook payload to MessageInput
    const messageInput = {
      text: body.text || body.message,
      buttonId: body.buttonId || body.payload,
      listRowId: body.listRowId,
      whatsappMessageId: body.messageId || body.id,
    };

    // 2. Call the Engine
    const engine = await this.getEngine();
    const result = await engine.processMessage({
      businessId,
      phone,
      message: messageInput,
    });

    // 3. Format response for Kapso
    return this.formatKapsoResponse(result);
  }

  private formatKapsoResponse(result: ProcessMessageResult): any {
    const { reply } = result;

    if (reply.buttons && reply.buttons.length > 0) {
      return {
        recipient_type: 'individual',
        type: 'interactive',
        interactive: {
          type: 'button',
          body: {
            text: reply.text,
          },
          action: {
            buttons: reply.buttons.map(btn => ({
              type: 'reply',
              reply: {
                id: btn.id,
                title: btn.title,
              },
            })),
          },
        },
      };
    }

    if (reply.list) {
      return {
        recipient_type: 'individual',
        type: 'interactive',
        interactive: {
          type: 'list',
          body: {
            text: reply.text,
          },
          action: {
            button: reply.list.buttonText,
            sections: reply.list.sections.map(sec => ({
              title: sec.title,
              rows: sec.rows.map(row => ({
                id: row.id,
                title: row.title,
                description: row.description,
              })),
            })),
          },
        },
      };
    }

    return {
      recipient_type: 'individual',
      type: 'text',
      text: {
        body: reply.text,
      },
    };
  }
}

export const kapsoWebhookService = new KapsoWebhookService();
