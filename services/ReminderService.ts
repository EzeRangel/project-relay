import { IJobRepository } from '../repositories/interfaces/IJobRepository';
import { IAppointmentRepository } from '../repositories/interfaces/IAppointmentRepository';
import { IBusinessSettingsRepository } from '../repositories/interfaces/IBusinessSettingsRepository';

export class ReminderService {
  private readonly jobRepo: IJobRepository;
  private readonly appointmentRepo: IAppointmentRepository;
  private readonly settingsRepo: IBusinessSettingsRepository;

  constructor(
    jobRepo: IJobRepository,
    appointmentRepo: IAppointmentRepository,
    settingsRepo: IBusinessSettingsRepository
  ) {
    this.jobRepo = jobRepo;
    this.appointmentRepo = appointmentRepo;
    this.settingsRepo = settingsRepo;
  }

  async processReminders(businessId: number, now: Date = new Date()): Promise<void> {
    // 1. Read defaultReminderHours from settings (default to 24 hours)
    const settings = await this.settingsRepo.findByBusinessId(businessId);
    const reminderHours = settings?.defaultReminderHours ?? 24;

    // 2. Define range for upcoming confirmed appointments: [now, now + reminderHours]
    const windowStart = now;
    const windowEnd = new Date(now.getTime() + reminderHours * 60 * 60 * 1000);

    // 3. Query confirmed appointments in the window
    const appointments = await this.appointmentRepo.findUpcomingConfirmed(
      businessId,
      windowStart,
      windowEnd
    );

    // 4. For each appointment, check active reminder jobs and enqueue if none exists
    for (const appointment of appointments) {
      const activeJobs = await this.jobRepo.findActiveJobsByTypeAndAppointmentId(
        'appointment.reminder',
        appointment.id
      );

      if (activeJobs.length === 0) {
        // Schedule reminder runAt (startsAt - reminderHours), capped at now (immediate)
        const scheduledTime = appointment.startsAt.getTime() - reminderHours * 60 * 60 * 1000;
        const runAt = new Date(Math.max(now.getTime(), scheduledTime));

        await this.jobRepo.enqueue({
          type: 'appointment.reminder',
          payload: { appointmentId: appointment.id },
          runAt,
          status: 'pending',
          attempts: 0,
          error: null,
        });
      }
    }
  }
}
