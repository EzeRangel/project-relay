import { eq, and } from 'drizzle-orm';
import { db } from '../../db/index';
import { services } from '../../db/schema';
import { IServiceRepository, Service } from '../interfaces/IServiceRepository';

export class DrizzleServiceRepository implements IServiceRepository {
  async findActiveByBusinessId(businessId: number): Promise<Service[]> {
    return await db.select()
      .from(services)
      .where(and(eq(services.businessId, businessId), eq(services.isActive, true)));
  }

  async findById(id: number): Promise<Service | null> {
    const result = await db.select()
      .from(services)
      .where(eq(services.id, id))
      .limit(1);
      
    return result[0] || null;
  }
}
