import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { jobs } from '../../db/schema';

export type Job = InferSelectModel<typeof jobs>;
export type NewJob = InferInsertModel<typeof jobs>;

export interface IJobRepository {
  enqueue(data: NewJob): Promise<Job>;
  findPendingJobsToRun(): Promise<Job[]>;
  markAsProcessing(id: number): Promise<Job>;
  updateStatus(id: number, status: 'completed' | 'failed', error?: string | null): Promise<Job>;
  findActiveJobsByTypeAndAppointmentId(type: string, appointmentId: number): Promise<Job[]>;
}
