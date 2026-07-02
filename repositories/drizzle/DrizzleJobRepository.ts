import { eq, and, lte, inArray, sql } from 'drizzle-orm';
import { db as globalDb } from '../../db/index';
import { jobs } from '../../db/schema';
import { IJobRepository, Job, NewJob } from '../interfaces/IJobRepository';

export class DrizzleJobRepository implements IJobRepository {
  private readonly db: any;

  constructor(dbClient = globalDb) {
    this.db = dbClient;
  }

  async enqueue(data: NewJob): Promise<Job> {
    const result = await this.db.insert(jobs).values(data).returning();
    return result[0];
  }

  async findPendingJobsToRun(): Promise<Job[]> {
    return await this.db
      .select()
      .from(jobs)
      .where(and(eq(jobs.status, 'pending'), lte(jobs.runAt, new Date())));
  }

  async markAsProcessing(id: number): Promise<Job> {
    const result = await this.db
      .update(jobs)
      .set({ status: 'processing', updatedAt: new Date() })
      .where(eq(jobs.id, id))
      .returning();
    return result[0];
  }

  async updateStatus(
    id: number,
    status: 'completed' | 'failed',
    error?: string | null
  ): Promise<Job> {
    const result = await this.db
      .update(jobs)
      .set({
        status,
        error: error || null,
        updatedAt: new Date(),
      })
      .where(eq(jobs.id, id))
      .returning();
    return result[0];
  }

  async findActiveJobsByTypeAndAppointmentId(
    type: string,
    appointmentId: number
  ): Promise<Job[]> {
    return await this.db
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.type, type),
          inArray(jobs.status, ['pending', 'processing']),
          sql`${jobs.payload}->>'appointmentId' = ${appointmentId.toString()}`
        )
      );
  }
}
