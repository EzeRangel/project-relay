import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { customers } from '../../db/schema';

export type Customer = InferSelectModel<typeof customers>;
export type NewCustomer = InferInsertModel<typeof customers>;

export interface ICustomerRepository {
  findByPhone(businessId: number, phone: string): Promise<Customer | null>;
  create(data: NewCustomer): Promise<Customer>;
  update(id: number, data: Partial<NewCustomer>): Promise<Customer>;
}
