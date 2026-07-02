import { DrizzleJobRepository } from '../repositories/drizzle/DrizzleJobRepository';

export class ReminderService {
  private jobRepo: DrizzleJobRepository;

  constructor() {
    this.jobRepo = new DrizzleJobRepository();
  }

  // TODO: Implement reminder logic using AppointmentRepository and JobRepository once AppointmentRepository is available
}
