import { eq, and } from 'drizzle-orm';
import { db } from '../../db/index';
import { customers } from '../../db/schema';
import { ICustomerRepository, Customer, NewCustomer } from '../interfaces/ICustomerRepository';

export class DrizzleCustomerRepository implements ICustomerRepository {
  async findByPhone(businessId: number, phone: string): Promise<Customer | null> {
    const result = await db.select()
      .from(customers)
      .where(and(eq(customers.businessId, businessId), eq(customers.phone, phone)))
      .limit(1);
    
    return result[0] || null;
  }

  async create(data: NewCustomer): Promise<Customer> {
    const result = await db.insert(customers).values(data).returning();
    return result[0];
  }

  async update(id: number, data: Partial<NewCustomer>): Promise<Customer> {
    const result = await db.update(customers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    return result[0];
  }
}
