import { eq, and } from 'drizzle-orm';
import { customers } from '../../db/schema';
import { ICustomerRepository, Customer, NewCustomer } from '../interfaces/ICustomerRepository';

export class DrizzleCustomerRepository implements ICustomerRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async findByPhone(businessId: number, phone: string): Promise<Customer | null> {
    const result = await this.db.select()
      .from(customers)
      .where(and(eq(customers.businessId, businessId), eq(customers.phone, phone)))
      .limit(1);
    
    return result[0] || null;
  }

  async create(data: NewCustomer): Promise<Customer> {
    const result = await this.db.insert(customers).values(data).returning();
    return result[0];
  }

  async update(id: number, data: Partial<NewCustomer>): Promise<Customer> {
    const result = await this.db.update(customers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    return result[0];
  }
}
