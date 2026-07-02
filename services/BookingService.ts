import { DrizzleCustomerRepository } from '../repositories/drizzle/DrizzleCustomerRepository';
import { DrizzleServiceRepository } from '../repositories/drizzle/DrizzleServiceRepository';
import { Customer } from '../repositories/interfaces/ICustomerRepository';
import { Service } from '../repositories/interfaces/IServiceRepository';

export class BookingService {
  private customerRepo: DrizzleCustomerRepository;
  private serviceRepo: DrizzleServiceRepository;

  constructor() {
    this.customerRepo = new DrizzleCustomerRepository();
    this.serviceRepo = new DrizzleServiceRepository();
  }

  async getAvailableServices(businessId: number): Promise<Service[]> {
    return await this.serviceRepo.findActiveByBusinessId(businessId);
  }

  async getOrCreateCustomer(businessId: number, phone: string, name?: string): Promise<Customer> {
    let customer = await this.customerRepo.findByPhone(businessId, phone);
    if (!customer) {
      customer = await this.customerRepo.create({ businessId, phone, name });
    } else if (name && !customer.name) {
      customer = await this.customerRepo.update(customer.id, { name });
    }
    return customer;
  }

  // TODO: Add Appointment creation logic once AppointmentRepository is available
}
