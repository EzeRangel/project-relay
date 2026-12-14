import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BookingService } from './BookingService';
import { BookingError } from './BookingError';
import { ICustomerRepository } from '../repositories/interfaces/ICustomerRepository';
import { IServiceRepository } from '../repositories/interfaces/IServiceRepository';
import { IAppointmentRepository } from '../repositories/interfaces/IAppointmentRepository';
import { IBusinessScheduleRepository } from '../repositories/interfaces/IBusinessScheduleRepository';
import { IBusinessRepository } from '../repositories/interfaces/IBusinessRepository';

describe('BookingService Unit Tests', () => {
  // Stub implementations
  const mockCustomerRepo: ICustomerRepository = {
    findByPhone: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  };

  const mockServiceRepo: IServiceRepository = {
    findActiveByBusinessId: vi.fn(),
    findByIds: vi.fn(),
    findById: vi.fn(),
  };

  const mockAppointmentRepo: IAppointmentRepository = {
    create: vi.fn(),
    createWithServices: vi.fn(),
    findOverlapping: vi.fn(),
    findUpcomingConfirmed: vi.fn(),
    updateStatus: vi.fn(),
    findById: vi.fn(),
  };

  const mockScheduleRepo: IBusinessScheduleRepository = {
    findByBusinessIdAndWeekday: vi.fn(),
  };

  const mockBusinessRepo: IBusinessRepository = {
    findById: vi.fn(),
    findFirstActive: vi.fn(),
    findOrCreateDemo: vi.fn(),
  };

  const bookingService = new BookingService(
    mockCustomerRepo,
    mockServiceRepo,
    mockAppointmentRepo,
    mockScheduleRepo,
    mockBusinessRepo
  );

  it('should successfully create an appointment when slot is open and within business hours', async () => {
    const startsAt = new Date('2026-07-06T10:00:00'); // A Monday

    // Mock Business: America/Mazatlan timezone
    vi.mocked(mockBusinessRepo.findById).mockResolvedValue({
      id: 1,
      name: 'Test Salon',
      phone: '+526691234567',
      whatsappPhoneNumber: '+526691234567',
      timezone: 'America/Mazatlan',
      address: '123 Main St',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Mock Services: duration 30 mins
    vi.mocked(mockServiceRepo.findByIds).mockResolvedValue([
      {
        id: 10,
        businessId: 1,
        name: 'Manicure',
        description: 'Manicure service',
        price: 15000,
        durationMinutes: 30,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    // Mock Business Schedule: Mon (1) 09:00 to 18:00
    vi.mocked(mockScheduleRepo.findByBusinessIdAndWeekday).mockResolvedValue({
      id: 1,
      businessId: 1,
      weekday: 1,
      startTime: '09:00:00',
      endTime: '18:00:00',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Mock No overlapping appointments
    vi.mocked(mockAppointmentRepo.findOverlapping).mockResolvedValue([]);

    // Mock createWithServices result
    vi.mocked(mockAppointmentRepo.createWithServices).mockResolvedValue({
      id: 100,
      businessId: 1,
      customerId: 5,
      status: 'pending',
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
      notes: null,
      confirmedAt: null,
      cancelledAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const appointment = await bookingService.createAppointment({
      businessId: 1,
      customerId: 5,
      startsAt,
      serviceIds: [10],
    });

    expect(appointment.id).toBe(100);
    expect(mockAppointmentRepo.createWithServices).toHaveBeenCalled();
  });

  it('should throw OUTSIDE_BUSINESS_HOURS when booking is outside schedule hours', async () => {
    const startsAt = new Date('2026-07-06T08:00:00'); // 8:00 AM (Monday)

    vi.mocked(mockBusinessRepo.findById).mockResolvedValue({
      id: 1,
      name: 'Test Salon',
      timezone: 'America/Mazatlan',
      phone: null,
      whatsappPhoneNumber: null,
      address: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.mocked(mockServiceRepo.findByIds).mockResolvedValue([
      {
        id: 10,
        businessId: 1,
        name: 'Manicure',
        description: null,
        price: 15000,
        durationMinutes: 30,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    vi.mocked(mockScheduleRepo.findByBusinessIdAndWeekday).mockResolvedValue({
      id: 1,
      businessId: 1,
      weekday: 1,
      startTime: '09:00:00',
      endTime: '18:00:00',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      bookingService.createAppointment({
        businessId: 1,
        customerId: 5,
        startsAt,
        serviceIds: [10],
      })
    ).rejects.toThrowError(new BookingError('OUTSIDE_BUSINESS_HOURS', 'Proposed time is outside business hours.'));
  });

  it('should throw OUTSIDE_BUSINESS_HOURS when there is no schedule configured for the day', async () => {
    const startsAt = new Date('2026-07-05T10:00:00'); // A Sunday

    vi.mocked(mockBusinessRepo.findById).mockResolvedValue({
      id: 1,
      name: 'Test Salon',
      timezone: 'America/Mazatlan',
      phone: null,
      whatsappPhoneNumber: null,
      address: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.mocked(mockServiceRepo.findByIds).mockResolvedValue([
      {
        id: 10,
        businessId: 1,
        name: 'Manicure',
        description: null,
        price: 15000,
        durationMinutes: 30,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    vi.mocked(mockScheduleRepo.findByBusinessIdAndWeekday).mockResolvedValue(null); // No Sunday schedule

    await expect(
      bookingService.createAppointment({
        businessId: 1,
        customerId: 5,
        startsAt,
        serviceIds: [10],
      })
    ).rejects.toThrowError(new BookingError('OUTSIDE_BUSINESS_HOURS', 'Proposed time is outside business hours.'));
  });

  it('should throw SLOT_OVERLAP when proposed slot overlaps a confirmed or pending appointment', async () => {
    const startsAt = new Date('2026-07-06T10:00:00'); // Monday

    vi.mocked(mockBusinessRepo.findById).mockResolvedValue({
      id: 1,
      name: 'Test Salon',
      timezone: 'America/Mazatlan',
      phone: null,
      whatsappPhoneNumber: null,
      address: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.mocked(mockServiceRepo.findByIds).mockResolvedValue([
      {
        id: 10,
        businessId: 1,
        name: 'Manicure',
        description: null,
        price: 15000,
        durationMinutes: 30,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    vi.mocked(mockScheduleRepo.findByBusinessIdAndWeekday).mockResolvedValue({
      id: 1,
      businessId: 1,
      weekday: 1,
      startTime: '09:00:00',
      endTime: '18:00:00',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Mock an overlapping confirmed appointment
    vi.mocked(mockAppointmentRepo.findOverlapping).mockResolvedValue([
      {
        id: 99,
        businessId: 1,
        customerId: 8,
        status: 'confirmed',
        startsAt: new Date('2026-07-06T10:15:00'),
        endsAt: new Date('2026-07-06T10:45:00'),
        notes: null,
        confirmedAt: new Date(),
        cancelledAt: null,
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    await expect(
      bookingService.createAppointment({
        businessId: 1,
        customerId: 5,
        startsAt,
        serviceIds: [10],
      })
    ).rejects.toThrowError(new BookingError('SLOT_OVERLAP', 'Proposed slot overlaps with an existing appointment.'));
  });

  it('should ignore cancelled appointments when checking for overlaps', async () => {
    const startsAt = new Date('2026-07-06T10:00:00');

    vi.mocked(mockBusinessRepo.findById).mockResolvedValue({
      id: 1,
      name: 'Test Salon',
      timezone: 'America/Mazatlan',
      phone: null,
      whatsappPhoneNumber: null,
      address: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.mocked(mockServiceRepo.findByIds).mockResolvedValue([
      {
        id: 10,
        businessId: 1,
        name: 'Manicure',
        description: null,
        price: 15000,
        durationMinutes: 30,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    vi.mocked(mockScheduleRepo.findByBusinessIdAndWeekday).mockResolvedValue({
      id: 1,
      businessId: 1,
      weekday: 1,
      startTime: '09:00:00',
      endTime: '18:00:00',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Mock overlapping cancelled appointment (should be ignored)
    vi.mocked(mockAppointmentRepo.findOverlapping).mockResolvedValue([
      {
        id: 99,
        businessId: 1,
        customerId: 8,
        status: 'cancelled',
        startsAt: new Date('2026-07-06T10:15:00'),
        endsAt: new Date('2026-07-06T10:45:00'),
        notes: null,
        confirmedAt: null,
        cancelledAt: new Date(),
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    // Mock createWithServices result
    vi.mocked(mockAppointmentRepo.createWithServices).mockResolvedValue({
      id: 101,
      businessId: 1,
      customerId: 5,
      status: 'pending',
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
      notes: null,
      confirmedAt: null,
      cancelledAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const appointment = await bookingService.createAppointment({
      businessId: 1,
      customerId: 5,
      startsAt,
      serviceIds: [10],
    });

    expect(appointment.id).toBe(101);
  });

  describe('getAvailableSlots', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-06T00:00:00'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should return available slots within business hours and excluding overlaps', async () => {
      vi.mocked(mockBusinessRepo.findById).mockResolvedValue({
        id: 1,
        name: 'Test Salon',
        timezone: 'America/Mazatlan',
        phone: null,
        whatsappPhoneNumber: null,
        address: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      vi.mocked(mockServiceRepo.findByIds).mockResolvedValue([
        {
          id: 10,
          businessId: 1,
          name: 'Manicure',
          description: null,
          price: 15000,
          durationMinutes: 30,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);

      vi.mocked(mockScheduleRepo.findByBusinessIdAndWeekday).mockResolvedValue({
        id: 1,
        businessId: 1,
        weekday: 1,
        startTime: '09:00:00',
        endTime: '11:00:00',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      vi.mocked(mockAppointmentRepo.findOverlapping).mockResolvedValue([
        {
          id: 99,
          businessId: 1,
          customerId: 8,
          status: 'confirmed',
          startsAt: new Date('2026-07-06T09:30:00'),
          endsAt: new Date('2026-07-06T10:00:00'),
          notes: null,
          confirmedAt: new Date(),
          cancelledAt: null,
          completedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);

      const slots = await bookingService.getAvailableSlots({
        businessId: 1,
        serviceIds: [10],
        dateStr: '2026-07-06',
      });

      expect(slots.length).toBe(3);
      expect(slots[0].toISOString()).toBe(new Date('2026-07-06T09:00:00').toISOString());
      expect(slots[1].toISOString()).toBe(new Date('2026-07-06T10:00:00').toISOString());
      expect(slots[2].toISOString()).toBe(new Date('2026-07-06T10:30:00').toISOString());
    });
  });
});
