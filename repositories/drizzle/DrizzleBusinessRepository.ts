import { asc, eq } from 'drizzle-orm';
import { businesses } from '../../db/schema';
import { IBusinessRepository, Business } from '../interfaces/IBusinessRepository';

export class DrizzleBusinessRepository implements IBusinessRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async findById(id: number): Promise<Business | null> {
    const result = await this.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, id))
      .limit(1);

    return result[0] || null;
  }

  async findFirstActive(): Promise<Business | null> {
    const result = await this.db
      .select()
      .from(businesses)
      .where(eq(businesses.isActive, true))
      .orderBy(asc(businesses.id))
      .limit(1);

    return result[0] || null;
  }
}
