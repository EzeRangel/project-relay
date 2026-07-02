import { InferSelectModel } from 'drizzle-orm';
import { businessSchedules } from '../../db/schema';

export type BusinessSchedule = InferSelectModel<typeof businessSchedules>;

export interface IBusinessScheduleRepository {
  findByBusinessIdAndWeekday(businessId: number, weekday: number): Promise<BusinessSchedule | null>;
}
