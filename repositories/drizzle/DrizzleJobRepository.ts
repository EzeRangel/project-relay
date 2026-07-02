import { eq, and, lte } from 'drizzle-orm';
import { db } from '../../db/index';
import { jobs } from '../../db/schema';
import { IJobRepository, Job, NewJob } from '../interfaces/IJobRepository';

export class DrizzleJobRepository implements IJobRepository {
  async enqueue(data: NewJob): Promise<Job> {
    const result = await db.insert(jobs).values(data).returning();
    return result[0];
  }

  async findPendingJobsToRun(): Promise<Job[]> {
    return await db.select()
      .from(jobs)
      .where(
        and(
          eq(jobs.status, 'pending'),
          lte(jobs.runAt, new Date())
        )
      );
  }

  async markAsProcessing(id: number): Promise<Job> {
    const result = await db.update(jobs)
      .set({ status: 'processing', updatedAt: new Date() })
      .where(eq(jobs.id, id))
      .returning();
    return result[0];
  }

  async updateStatus(id: number, status: 'completed' | 'failed', error?: string | null): Promise<Job> {
    const result = await db.update(jobs)
      .set({ 
        status, 
        error: error || null,
        updatedAt: new Date() 
      })
      .where(eq(jobs.id, id))
      .returning();
    return result[0];
  }
}
