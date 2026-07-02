import { eq } from 'drizzle-orm';
import { businessSettings } from '../../db/schema';
import {
  IBusinessSettingsRepository,
  BusinessSettings,
} from '../interfaces/IBusinessSettingsRepository';

export class DrizzleBusinessSettingsRepository implements IBusinessSettingsRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async findByBusinessId(businessId: number): Promise<BusinessSettings | null> {
    const result = await this.db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.businessId, businessId))
      .limit(1);

    return result[0] || null;
  }
}
