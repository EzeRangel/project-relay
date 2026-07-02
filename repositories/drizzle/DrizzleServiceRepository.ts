import { eq, and, inArray } from 'drizzle-orm';
import { db as globalDb } from '../../db/index';
import { services } from '../../db/schema';
import { IServiceRepository, Service } from '../interfaces/IServiceRepository';

export class DrizzleServiceRepository implements IServiceRepository {
  private readonly db: any;

  constructor(dbClient = globalDb) {
    this.db = dbClient;
  }

  async findActiveByBusinessId(businessId: number): Promise<Service[]> {
    return await this.db
      .select()
      .from(services)
      .where(and(eq(services.businessId, businessId), eq(services.isActive, true)));
  }

  async findById(id: number): Promise<Service | null> {
    const result = await this.db
      .select()
      .from(services)
      .where(eq(services.id, id))
      .limit(1);

    return result[0] || null;
  }

  async findByIds(ids: number[]): Promise<Service[]> {
    if (ids.length === 0) return [];
    return await this.db
      .select()
      .from(services)
      .where(inArray(services.id, ids));
  }
}
