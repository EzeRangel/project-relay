import { IConversationRepository } from '../../repositories/interfaces/IConversationRepository';
import { IMessageRepository } from '../../repositories/interfaces/IMessageRepository';
import { IServiceRepository } from '../../repositories/interfaces/IServiceRepository';
import { BookingService } from '../BookingService';
import { IIntentParser, MessageInput } from './IntentParser';
import { ConversationState, Intent, StateData, TRANSITION_TABLE } from './types';
import { createInitialStateData, incrementInvalidAttempts, resetInvalidAttempts } from './stateData';

export interface ProcessMessageResult {
  reply: {
    text: string;
    buttons?: { id: string; title: string }[];
    list?: {
      title: string;
      buttonText: string;
      sections: {
        title: string;
        rows: { id: string; title: string; description?: string }[];
      }[];
    };
  };
  nextState: ConversationState;
}

export class ConversationEngine {
  private readonly conversationRepo: IConversationRepository;
  private readonly messageRepo: IMessageRepository;
  private readonly serviceRepo: IServiceRepository;
  private readonly bookingService: BookingService;
  private readonly intentParser: IIntentParser;

  constructor(
    conversationRepo: IConversationRepository,
    messageRepo: IMessageRepository,
    serviceRepo: IServiceRepository,
    bookingService: BookingService,
    intentParser: IIntentParser
  ) {
    this.conversationRepo = conversationRepo;
    this.messageRepo = messageRepo;
    this.serviceRepo = serviceRepo;
    this.bookingService = bookingService;
    this.intentParser = intentParser;
  }

  async processMessage(input: {
    businessId: number;
    phone: string;
    message: MessageInput;
  }): Promise<ProcessMessageResult> {
    const { businessId, phone, message } = input;

    // 1. Get or create customer
    const customer = await this.bookingService.getOrCreateCustomer(businessId, phone);

    // 2. Get active conversation or create it
    let conversation = await this.conversationRepo.findActiveByBusinessAndPhone(businessId, phone);
    if (!conversation) {
      conversation = await this.conversationRepo.create({
        businessId,
        customerId: customer.id,
        currentState: 'START',
        status: 'active',
        stateData: createInitialStateData(),
      });
    }

    const currentState = conversation.currentState as ConversationState;

    // Deduplication check: if whatsappMessageId is provided, check if it's already processed
    if (message.whatsappMessageId) {
      const existingMsg = await this.messageRepo.findByWhatsappMessageId(message.whatsappMessageId);
      if (existingMsg) {
        const convMessages = await this.messageRepo.findByConversationId(conversation.id);
        const lastBotMsg = [...convMessages].reverse().find(m => m.senderType === 'bot');
        return {
          reply: { text: lastBotMsg ? lastBotMsg.content : 'Mensaje ya procesado.' },
          nextState: currentState,
        };
      }
    }

    const stateData = (conversation.stateData as StateData) || createInitialStateData();

    // Save customer message
    await this.messageRepo.create({
      conversationId: conversation.id,
      senderType: 'customer',
      content: message.text || message.buttonId || message.listRowId || '',
      whatsappMessageId: message.whatsappMessageId,
    });

    // 3. If in HUMAN state, bot ignores standard messages (until closed by human)
    if (currentState === 'HUMAN') {
      const replyText = 'Te paso con un humano, en breve te atenderán.';
      await this.messageRepo.create({
        conversationId: conversation.id,
        senderType: 'bot',
        content: replyText,
      });
      return {
        reply: { text: replyText },
        nextState: 'HUMAN',
      };
    }

    // 4. Parse Intent
    const intent = this.intentParser.parseIntent(message, currentState);

    // 5. Handle Intent and determine next state / context updates
    let nextState = TRANSITION_TABLE[currentState]?.[intent] || currentState;
    let newStateData = { ...stateData };
    let bookingError: string | undefined = undefined;

    if (intent === 'INVALID') {
      newStateData = incrementInvalidAttempts(newStateData);
      if (newStateData.invalidAttemptsCount >= 3) {
        nextState = 'HUMAN';
      }
    } else {
      newStateData = resetInvalidAttempts(newStateData);
    }

    // Global CANCEL_BOOKING handler: overrides transition and clears data
    if (intent === 'CANCEL_BOOKING') {
      nextState = 'START';
      newStateData = createInitialStateData();
    }

    // State change preprocessing (extract data from current state's inputs)
    switch (currentState) {
      case 'START':
        if (intent === 'BOOK_APPOINTMENT') {
          newStateData.servicePhase = 'selecting';
        }
        break;

      case 'SERVICE':
        if (intent === 'SELECT_SERVICE' && message.listRowId) {
          const serviceId = Number(message.listRowId.replace('srv_', ''));
          if (!newStateData.serviceIds.includes(serviceId)) {
            newStateData.serviceIds.push(serviceId);
          }
          newStateData.servicePhase = 'confirming';
        }
        if (intent === 'CONFIRM_ADD_SERVICE') {
          newStateData.servicePhase = 'selecting';
        }
        break;

      case 'DATE':
        if (intent === 'SELECT_DATE') {
          if (message.listRowId) {
            newStateData.selectedDate = message.listRowId.replace('dt_', '');
          } else if (message.buttonId && message.buttonId.startsWith('btn_week_')) {
            newStateData.weekOffset = Number(message.buttonId.replace('btn_week_', ''));
            // Stay in DATE state when changing weeks
            nextState = 'DATE';
          }
        }
        break;

      case 'TIME':
        if (intent === 'SELECT_TIME_PERIOD' && message.buttonId) {
          newStateData.timeOfDay = message.buttonId === 'btn_time_morning' ? 'morning' : 'afternoon';
        }
        if (intent === 'SELECT_TIME' && message.listRowId) {
          newStateData.selectedTime = message.listRowId.replace('tm_', '');
        }
        break;

      case 'CONFIRMATION':
        if (intent === 'CONFIRM_BOOKING') {
          const startsAt = new Date(`${newStateData.selectedDate}T${newStateData.selectedTime}:00`);
          try {
            await this.bookingService.createAppointment({
              businessId,
              customerId: customer.id,
              startsAt,
              serviceIds: newStateData.serviceIds,
            });
            nextState = 'BOOKED';
          } catch (err: any) {
            nextState = 'TIME';
            newStateData.selectedTime = undefined;
            newStateData.timeOfDay = undefined;
            bookingError = err.message;
          }
        }
        break;

      case 'BOOKED':
        // Any intent in BOOKED transitions to START and resets context
        nextState = 'START';
        newStateData = createInitialStateData();
        break;
    }

    // 6. Action Execution & Reply Rendering based on nextState
    let reply: ProcessMessageResult['reply'] = { text: '' };

    // Handle transition to HUMAN
    if (nextState === 'HUMAN') {
      reply = {
        text: 'Te paso con un humano, en breve te atenderán.',
      };
      await this.conversationRepo.updateState(conversation.id, 'HUMAN');
      await this.conversationRepo.updateStateData(conversation.id, newStateData);
      await this.messageRepo.create({
        conversationId: conversation.id,
        senderType: 'bot',
        content: reply.text,
      });
      return { reply, nextState: 'HUMAN' };
    }

    switch (nextState) {
      case 'START':
        if (intent === 'CANCEL_BOOKING') {
          reply = {
            text: 'Reserva cancelada. ¿Te gustaría volver a empezar?',
            buttons: [
              { id: 'btn_book_appointment', title: 'Reservar Cita' },
              { id: 'btn_talk_to_human', title: 'Hablar con Humano' },
            ],
          };
        } else {
          reply = {
            text: '¡Hola! Bienvenido a nuestro servicio de citas. ¿Te gustaría agendar una cita?',
            buttons: [
              { id: 'btn_book_appointment', title: 'Reservar Cita' },
              { id: 'btn_talk_to_human', title: 'Hablar con Humano' },
            ],
          };
        }
        break;

      case 'SERVICE':
        if (newStateData.servicePhase === 'selecting') {
          const availableServices = await this.bookingService.getAvailableServices(businessId);
          reply = {
            text: 'Por favor selecciona el servicio que deseas agendar:',
            list: {
              title: 'Servicios Disponibles',
              buttonText: 'Ver Servicios',
              sections: [
                {
                  title: 'Servicios',
                  rows: availableServices.map(s => ({
                    id: `srv_${s.id}`,
                    title: s.name,
                    description: `$${(s.price / 100).toFixed(2)} - ${s.durationMinutes} min`,
                  })),
                },
              ],
            },
          };
        } else {
          reply = {
            text: '¿Te gustaría agregar otro servicio a tu cita?',
            buttons: [
              { id: 'btn_add_service_yes', title: 'Sí, agregar otro' },
              { id: 'btn_add_service_no', title: 'No, continuar' },
            ],
          };
        }
        break;

      case 'DATE':
        reply = await this.renderDateOptions(businessId, newStateData);
        break;

      case 'TIME':
        if (bookingError) {
          reply = {
            text: `Lo sentimos, ocurrió un problema al agendar tu cita: ${bookingError}. Por favor intenta con otro horario.`,
            buttons: [
              { id: 'btn_time_morning', title: 'Mañana (antes 1 PM)' },
              { id: 'btn_time_afternoon', title: 'Tarde (1 PM o después)' },
            ],
          };
        } else if (newStateData.timeOfDay) {
          reply = await this.renderTimeOptions(businessId, newStateData);
        } else {
          reply = {
            text: '¿Qué horario prefieres para tu cita?',
            buttons: [
              { id: 'btn_time_morning', title: 'Mañana (antes 1 PM)' },
              { id: 'btn_time_afternoon', title: 'Tarde (1 PM o después)' },
            ],
          };
        }
        break;

      case 'CONFIRMATION':
        reply = await this.renderConfirmationOptions(newStateData);
        break;

      case 'BOOKED':
        reply = {
          text: '¡Tu cita ha sido agendada con éxito! Te esperamos.',
          buttons: [
            { id: 'btn_book_appointment', title: 'Reservar otra cita' },
            { id: 'btn_talk_to_human', title: 'Hablar con un humano' },
          ],
        };
        break;
    }

    if (intent === 'INVALID' && nextState !== 'HUMAN') {
      reply.text = `Entrada no válida. ${reply.text}`;
    }

    // Save bot reply
    await this.messageRepo.create({
      conversationId: conversation.id,
      senderType: 'bot',
      content: reply.text,
    });

    // Save state
    await this.conversationRepo.updateState(conversation.id, nextState);
    await this.conversationRepo.updateStateData(conversation.id, newStateData);

    return { reply, nextState };
  }

  private async renderDateOptions(businessId: number, stateData: StateData): Promise<ProcessMessageResult['reply']> {
    const weekOffset = stateData.weekOffset || 0;
    const now = new Date();
    const baseDate = new Date(now.getTime() + weekOffset * 7 * 24 * 60 * 60 * 1000);

    const rows: { id: string; title: string; description?: string }[] = [];
    const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    for (let i = 0; i < 7; i++) {
      const date = new Date(baseDate.getTime() + i * 24 * 60 * 60 * 1000);
      const isOpen = await this.bookingService.isWeekdayOpen(businessId, date.getDay());
      if (!isOpen) {
        continue;
      }
      const yyyy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      const dd = String(date.getDate()).padStart(2, '0');
      const formattedDate = `${yyyy}-${mm}-${dd}`;

      const dayName = weekdays[date.getDay()];
      const dayNum = date.getDate();
      const monthName = months[date.getMonth()];

      rows.push({
        id: `dt_${formattedDate}`,
        title: `${dayName} ${dayNum} de ${monthName}`,
      });
    }

    const weekLabel = weekOffset === 0 ? 'Esta semana' : weekOffset === 1 ? 'Próxima semana' : `En ${weekOffset} semanas`;

    return {
      text: `Por favor selecciona un día para tu cita (${weekLabel}):`,
      list: {
        title: 'Fechas Disponibles',
        buttonText: 'Ver Fechas',
        sections: [{ title: 'Días', rows }],
      },
      buttons: [
        { id: 'btn_week_0', title: 'Esta semana' },
        { id: 'btn_week_1', title: 'Próxima semana' },
        { id: 'btn_week_2', title: 'En 2 semanas' },
      ],
    };
  }

  private async renderTimeOptions(businessId: number, stateData: StateData): Promise<ProcessMessageResult['reply']> {
    const { serviceIds, selectedDate, timeOfDay } = stateData;
    if (!selectedDate) {
      return { text: 'Ocurrió un error. Por favor vuelve a seleccionar la fecha.' };
    }

    const availableSlots = await this.bookingService.getAvailableSlots({
      businessId,
      serviceIds,
      dateStr: selectedDate,
    });

    const filteredSlots = availableSlots.filter(slot => {
      const hour = slot.getHours();
      return timeOfDay === 'morning' ? hour < 13 : hour >= 13;
    });

    if (filteredSlots.length === 0) {
      const otherPeriod = timeOfDay === 'morning' ? 'tarde' : 'mañana';
      return {
        text: `No hay horarios disponibles por la ${timeOfDay === 'morning' ? 'mañana' : 'tarde'} para la fecha elegida. ¿Deseas ver horarios de la ${otherPeriod}?`,
        buttons: [
          { id: timeOfDay === 'morning' ? 'btn_time_afternoon' : 'btn_time_morning', title: `Ver horarios de la ${otherPeriod}` },
          { id: 'btn_week_0', title: 'Cambiar Fecha' },
        ],
      };
    }

    const rows = filteredSlots.map(slot => {
      const hh = String(slot.getHours()).padStart(2, '0');
      const mm = String(slot.getMinutes()).padStart(2, '0');
      const timeStr = `${hh}:${mm}`;
      const ampm = slot.getHours() >= 12 ? 'PM' : 'AM';
      const displayHour = slot.getHours() % 12 || 12;
      return {
        id: `tm_${timeStr}`,
        title: `${displayHour}:${mm} ${ampm}`,
      };
    });

    return {
      text: `Selecciona una hora para el día ${selectedDate}:`,
      list: {
        title: 'Horarios Disponibles',
        buttonText: 'Ver Horas',
        sections: [{ title: 'Horas', rows }],
      },
    };
  }

  private async renderConfirmationOptions(stateData: StateData): Promise<ProcessMessageResult['reply']> {
    const services = await this.serviceRepo.findByIds(stateData.serviceIds);
    const serviceNames = services.map(s => s.name).join(', ');
    const totalPrice = services.reduce((sum, s) => sum + s.price, 0);

    return {
      text: `Por favor confirma los detalles de tu cita:\n\n` +
            `- Servicio(s): ${serviceNames}\n` +
            `- Fecha: ${stateData.selectedDate}\n` +
            `- Hora: ${stateData.selectedTime}\n` +
            `- Total: $${(totalPrice / 100).toFixed(2)}\n\n` +
            `¿Deseas confirmar la reserva?`,
      buttons: [
        { id: 'btn_confirm_booking', title: 'Confirmar Cita' },
        { id: 'btn_cancel_booking', title: 'Cancelar' },
      ],
    };
  }
}
