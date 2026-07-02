import { eq, and } from 'drizzle-orm';
import { businessSchedules } from '../../db/schema';
import {
  IBusinessScheduleRepository,
  BusinessSchedule,
} from '../interfaces/IBusinessScheduleRepository';

export class DrizzleBusinessScheduleRepository implements IBusinessScheduleRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async findByBusinessIdAndWeekday(
    businessId: number,
    weekday: number
  ): Promise<BusinessSchedule | null> {
    const result = await this.db
      .select()
      .from(businessSchedules)
      .where(
        and(
          eq(businessSchedules.businessId, businessId),
          eq(businessSchedules.weekday, weekday)
        )
      )
      .limit(1);

    return result[0] || null;
  }
}
