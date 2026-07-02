import { InferSelectModel } from 'drizzle-orm';
import { businessSettings } from '../../db/schema';

export type BusinessSettings = InferSelectModel<typeof businessSettings>;

export interface IBusinessSettingsRepository {
  findByBusinessId(businessId: number): Promise<BusinessSettings | null>;
}
