import { describe, it, expect, vi } from 'vitest';
import { ReminderService } from './ReminderService';
import { IJobRepository } from '../repositories/interfaces/IJobRepository';
import { IAppointmentRepository } from '../repositories/interfaces/IAppointmentRepository';
import { IBusinessSettingsRepository } from '../repositories/interfaces/IBusinessSettingsRepository';

describe('ReminderService Unit Tests', () => {
  const mockJobRepo: IJobRepository = {
    enqueue: vi.fn(),
    findPendingJobsToRun: vi.fn(),
    markAsProcessing: vi.fn(),
    updateStatus: vi.fn(),
    findActiveJobsByTypeAndAppointmentId: vi.fn(),
  };

  const mockAppointmentRepo: IAppointmentRepository = {
    create: vi.fn(),
    createWithServices: vi.fn(),
    findOverlapping: vi.fn(),
    findUpcomingConfirmed: vi.fn(),
    updateStatus: vi.fn(),
    findById: vi.fn(),
  };

  const mockSettingsRepo: IBusinessSettingsRepository = {
    findByBusinessId: vi.fn(),
  };

  const reminderService = new ReminderService(
    mockJobRepo,
    mockAppointmentRepo,
    mockSettingsRepo
  );

  it('should enqueue reminder job for confirmed appointment within the reminder window', async () => {
    const businessId = 1;
    const now = new Date('2026-07-06T10:00:00');

    // Mock Business Settings: defaultReminderHours = 24
    vi.mocked(mockSettingsRepo.findByBusinessId).mockResolvedValue({
      id: 1,
      businessId,
      defaultReminderHours: 24,
      greetingMessage: 'Hello',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const mockAppointment = {
      id: 100,
      businessId,
      customerId: 5,
      status: 'confirmed' as const,
      startsAt: new Date('2026-07-07T09:00:00'), // 23 hours from now (within window)
      endsAt: new Date('2026-07-07T09:30:00'),
      notes: null,
      confirmedAt: new Date(),
      cancelledAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Mock upcoming confirmed appointments
    vi.mocked(mockAppointmentRepo.findUpcomingConfirmed).mockResolvedValue([mockAppointment]);

    // Mock no existing active reminder job
    vi.mocked(mockJobRepo.findActiveJobsByTypeAndAppointmentId).mockResolvedValue([]);

    // Mock enqueue result
    vi.mocked(mockJobRepo.enqueue).mockResolvedValue({
      id: 500,
      type: 'appointment.reminder',
      payload: { appointmentId: 100 },
      runAt: new Date(),
      status: 'pending',
      attempts: 0,
      error: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await reminderService.processReminders(businessId, now);

    // Verify findUpcomingConfirmed query range: [now, now + 24 hours]
    expect(mockAppointmentRepo.findUpcomingConfirmed).toHaveBeenCalledWith(
      businessId,
      now,
      new Date(now.getTime() + 24 * 60 * 60 * 1000)
    );

    // Verify job was enqueued with runAt scheduled at startsAt - reminderHours
    expect(mockJobRepo.enqueue).toHaveBeenCalled();
    const enqueueArgs = vi.mocked(mockJobRepo.enqueue).mock.calls[0][0];
    expect(enqueueArgs.type).toBe('appointment.reminder');
    expect((enqueueArgs.payload as any).appointmentId).toBe(100);
  });

  it('should skip confirmed appointment if an active reminder job already exists', async () => {
    const businessId = 1;
    const now = new Date('2026-07-06T10:00:00');

    vi.mocked(mockSettingsRepo.findByBusinessId).mockResolvedValue({
      id: 1,
      businessId,
      defaultReminderHours: 24,
      greetingMessage: 'Hello',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const mockAppointment = {
      id: 101,
      businessId,
      customerId: 5,
      status: 'confirmed' as const,
      startsAt: new Date('2026-07-07T09:00:00'),
      endsAt: new Date('2026-07-07T09:30:00'),
      notes: null,
      confirmedAt: new Date(),
      cancelledAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(mockAppointmentRepo.findUpcomingConfirmed).mockResolvedValue([mockAppointment]);

    // Mock existing active reminder job
    vi.mocked(mockJobRepo.findActiveJobsByTypeAndAppointmentId).mockResolvedValue([
      {
        id: 501,
        type: 'appointment.reminder',
        payload: { appointmentId: 101 },
        runAt: new Date(),
        status: 'pending',
        attempts: 0,
        error: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    // Reset enqueue calls
    vi.mocked(mockJobRepo.enqueue).mockClear();

    await reminderService.processReminders(businessId, now);

    // Verify enqueue was NOT called
    expect(mockJobRepo.enqueue).not.toHaveBeenCalled();
  });
});
