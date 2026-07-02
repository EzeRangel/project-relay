import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConversationEngine } from './ConversationEngine';
import { ButtonIntentParser } from './IntentParser';
import { IConversationRepository } from '../../repositories/interfaces/IConversationRepository';
import { IMessageRepository } from '../../repositories/interfaces/IMessageRepository';
import { IServiceRepository } from '../../repositories/interfaces/IServiceRepository';
import { BookingService } from '../BookingService';
import { createInitialStateData } from './stateData';

describe('ConversationEngine Unit Tests', () => {
  let conversationRepo: IConversationRepository;
  let messageRepo: IMessageRepository;
  let serviceRepo: IServiceRepository;
  let bookingService: BookingService;
  let engine: ConversationEngine;

  const mockBusinessId = 1;
  const mockPhone = '+526691234567';

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-06T00:00:00')); // A Monday

    conversationRepo = {
      findActiveByBusinessAndPhone: vi.fn(),
      create: vi.fn(),
      updateState: vi.fn(),
      updateStateData: vi.fn(),
      close: vi.fn(),
    };

    messageRepo = {
      create: vi.fn(),
      findByConversationId: vi.fn(),
      findByWhatsappMessageId: vi.fn(),
    };

    serviceRepo = {
      findActiveByBusinessId: vi.fn(),
      findByIds: vi.fn(),
      findById: vi.fn(),
    };

    bookingService = {
      getAvailableServices: vi.fn(),
      getOrCreateCustomer: vi.fn(),
      createAppointment: vi.fn(),
      getAvailableSlots: vi.fn(),
      isWeekdayOpen: vi.fn(),
    } as unknown as BookingService;

    const intentParser = new ButtonIntentParser();

    engine = new ConversationEngine(
      conversationRepo,
      messageRepo,
      serviceRepo,
      bookingService,
      intentParser
    );

    // Default mock behaviors
    vi.mocked(bookingService.getOrCreateCustomer).mockResolvedValue({
      id: 5,
      businessId: mockBusinessId,
      name: 'Test Customer',
      phone: mockPhone,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.mocked(bookingService.getAvailableServices).mockResolvedValue([
      {
        id: 10,
        businessId: mockBusinessId,
        name: 'Manicure',
        price: 15000,
        durationMinutes: 30,
        isActive: true,
        description: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    vi.mocked(bookingService.isWeekdayOpen).mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should initialize conversation in START and move to SERVICE when booking intent is sent', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue(null);
    vi.mocked(conversationRepo.create).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'START',
      status: 'active',
      stateData: createInitialStateData(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', buttonId: 'btn_book_appointment' },
    });

    expect(result.nextState).toBe('SERVICE');
    expect(result.reply.list).toBeDefined();
    expect(result.reply.list!.sections[0].rows[0].title).toBe('Manicure');
    expect(conversationRepo.create).toHaveBeenCalled();
  });

  it('should handle service selection and ask if user wants to add another service', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'SERVICE',
      status: 'active',
      stateData: { serviceIds: [], servicePhase: 'selecting', invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', listRowId: 'srv_10' },
    });

    expect(result.nextState).toBe('SERVICE');
    expect(result.reply.buttons).toBeDefined();
    expect(result.reply.buttons![0].id).toBe('btn_add_service_yes');
  });

  it('should transition to DATE when user declines adding more services', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'SERVICE',
      status: 'active',
      stateData: { serviceIds: [10], servicePhase: 'confirming', invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', buttonId: 'btn_add_service_no' },
    });

    expect(result.nextState).toBe('DATE');
    expect(result.reply.list).toBeDefined();
    expect(result.reply.buttons).toBeDefined();
  });

  it('should transition to TIME and ask morning/afternoon when date is selected', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'DATE',
      status: 'active',
      stateData: { serviceIds: [10], invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', listRowId: 'dt_2026-07-06' },
    });

    expect(result.nextState).toBe('TIME');
    expect(result.reply.buttons).toBeDefined();
    expect(result.reply.buttons![0].id).toBe('btn_time_morning');
  });

  it('should render time slots when morning is selected', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'TIME',
      status: 'active',
      stateData: { serviceIds: [10], selectedDate: '2026-07-06', invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.mocked(bookingService.getAvailableSlots).mockResolvedValue([
      new Date('2026-07-06T09:00:00'),
      new Date('2026-07-06T14:00:00'),
    ]);

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', buttonId: 'btn_time_morning' },
    });

    expect(result.nextState).toBe('TIME');
    expect(result.reply.list).toBeDefined();
    expect(result.reply.list!.sections[0].rows.length).toBe(1);
    expect(result.reply.list!.sections[0].rows[0].id).toBe('tm_09:00');
  });

  it('should transition to CONFIRMATION when time slot is selected', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'TIME',
      status: 'active',
      stateData: { serviceIds: [10], selectedDate: '2026-07-06', timeOfDay: 'morning', invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.mocked(serviceRepo.findByIds).mockResolvedValue([
      {
        id: 10,
        businessId: mockBusinessId,
        name: 'Manicure',
        price: 15000,
        durationMinutes: 30,
        isActive: true,
        description: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', listRowId: 'tm_09:00' },
    });

    expect(result.nextState).toBe('CONFIRMATION');
    expect(result.reply.text).toContain('Manicure');
    expect(result.reply.text).toContain('2026-07-06');
    expect(result.reply.text).toContain('09:00');
  });

  it('should book appointment and transition to BOOKED when confirmation is accepted', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'CONFIRMATION',
      status: 'active',
      stateData: { serviceIds: [10], selectedDate: '2026-07-06', selectedTime: '09:00', invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', buttonId: 'btn_confirm_booking' },
    });

    expect(result.nextState).toBe('BOOKED');
    expect(bookingService.createAppointment).toHaveBeenCalledWith({
      businessId: mockBusinessId,
      customerId: 5,
      startsAt: new Date('2026-07-06T09:00:00'),
      serviceIds: [10],
    });
  });

  it('should auto-escalate to HUMAN after 3 consecutive invalid inputs', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'START',
      status: 'active',
      stateData: { serviceIds: [], invalidAttemptsCount: 2 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: 'Some invalid input' },
    });

    expect(result.nextState).toBe('HUMAN');
    expect(result.reply.text).toContain('Te paso con un humano');
    expect(conversationRepo.updateState).toHaveBeenCalledWith(100, 'HUMAN');
  });

  it('should transition to START and clear context from BOOKED state for any intent', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'BOOKED',
      status: 'active',
      stateData: { serviceIds: [10], selectedDate: '2026-07-06', selectedTime: '09:00', invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: 'Random message after booking' },
    });

    expect(result.nextState).toBe('START');
    expect(result.reply.text).toContain('Bienvenido a nuestro servicio de citas');
    expect(conversationRepo.updateStateData).toHaveBeenCalledWith(100, createInitialStateData());
  });

  it('should transition to START and clear context when CANCEL_BOOKING is triggered in SERVICE, DATE or TIME', async () => {
    const statesToTest: ('SERVICE' | 'DATE' | 'TIME')[] = ['SERVICE', 'DATE', 'TIME'];

    for (const state of statesToTest) {
      vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
        id: 100,
        businessId: mockBusinessId,
        customerId: 5,
        currentState: state,
        status: 'active',
        stateData: { serviceIds: [10], selectedDate: '2026-07-06', invalidAttemptsCount: 0 },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await engine.processMessage({
        businessId: mockBusinessId,
        phone: mockPhone,
        message: { text: '', buttonId: 'btn_cancel_booking' },
      });

      expect(result.nextState).toBe('START');
      expect(result.reply.text).toContain('Reserva cancelada');
      expect(conversationRepo.updateStateData).toHaveBeenCalledWith(100, createInitialStateData());
    }
  });

  it('should prevent duplicate processing when whatsappMessageId is already processed', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'START',
      status: 'active',
      stateData: createInitialStateData(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Mock that the message exists
    vi.mocked(messageRepo.findByWhatsappMessageId).mockResolvedValue({
      id: 50,
      conversationId: 100,
      senderType: 'customer',
      content: 'reservar',
      whatsappMessageId: 'duplicate_wa_123',
      createdAt: new Date(),
    });

    // Mock previous conversation messages (customer then bot reply)
    vi.mocked(messageRepo.findByConversationId).mockResolvedValue([
      {
        id: 50,
        conversationId: 100,
        senderType: 'customer',
        content: 'reservar',
        whatsappMessageId: 'duplicate_wa_123',
        createdAt: new Date(),
      },
      {
        id: 51,
        conversationId: 100,
        senderType: 'bot',
        content: 'Por favor selecciona el servicio...',
        whatsappMessageId: null,
        createdAt: new Date(),
      },
    ]);

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: 'reservar', whatsappMessageId: 'duplicate_wa_123' },
    });

    expect(result.reply.text).toBe('Por favor selecciona el servicio...');
    // Should NOT create new message or update state
    expect(messageRepo.create).not.toHaveBeenCalled();
    expect(conversationRepo.updateState).not.toHaveBeenCalled();
  });

  it('should support MessageInput with undefined text', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'START',
      status: 'active',
      stateData: createInitialStateData(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: undefined, buttonId: 'btn_book_appointment' },
    });

    expect(result.nextState).toBe('SERVICE');
  });

  it('should only render open weekdays in date list options', async () => {
    vi.mocked(conversationRepo.findActiveByBusinessAndPhone).mockResolvedValue({
      id: 100,
      businessId: mockBusinessId,
      customerId: 5,
      currentState: 'SERVICE',
      status: 'active',
      stateData: { serviceIds: [10], servicePhase: 'confirming', invalidAttemptsCount: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Mock Wednesdays (3) and Sundays (0) as closed
    vi.mocked(bookingService.isWeekdayOpen).mockImplementation(async (busId, day) => {
      return day !== 0 && day !== 3;
    });

    const result = await engine.processMessage({
      businessId: mockBusinessId,
      phone: mockPhone,
      message: { text: '', buttonId: 'btn_add_service_no' },
    });

    expect(result.nextState).toBe('DATE');
    expect(result.reply.list).toBeDefined();

    const datesRows = result.reply.list!.sections[0].rows;
    // Base date is Monday July 6, 2026.
    // Mon (6th) -> open (1)
    // Tue (7th) -> open (2)
    // Wed (8th) -> closed (3) -> Omitted
    // Thu (9th) -> open (4)
    // Fri (10th) -> open (5)
    // Sat (11th) -> open (6)
    // Sun (12th) -> closed (0) -> Omitted
    expect(datesRows.length).toBe(5);

    expect(datesRows.find(r => r.id === 'dt_2026-07-08')).toBeUndefined();
    expect(datesRows.find(r => r.id === 'dt_2026-07-12')).toBeUndefined();

    // Check one that is open
    expect(datesRows.find(r => r.id === 'dt_2026-07-06')).toBeDefined();
  });
});
