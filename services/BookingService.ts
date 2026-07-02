import { ICustomerRepository, Customer } from '../repositories/interfaces/ICustomerRepository';
import { IServiceRepository, Service } from '../repositories/interfaces/IServiceRepository';
import { IAppointmentRepository, Appointment } from '../repositories/interfaces/IAppointmentRepository';
import { IBusinessScheduleRepository } from '../repositories/interfaces/IBusinessScheduleRepository';
import { IBusinessRepository } from '../repositories/interfaces/IBusinessRepository';
import { BookingError } from './BookingError';
import { getLocalTimeInTimezone } from '../lib/time';

export class BookingService {
  private readonly customerRepo: ICustomerRepository;
  private readonly serviceRepo: IServiceRepository;
  private readonly appointmentRepo: IAppointmentRepository;
  private readonly scheduleRepo: IBusinessScheduleRepository;
  private readonly businessRepo: IBusinessRepository;

  constructor(
    customerRepo: ICustomerRepository,
    serviceRepo: IServiceRepository,
    appointmentRepo: IAppointmentRepository,
    scheduleRepo: IBusinessScheduleRepository,
    businessRepo: IBusinessRepository
  ) {
    this.customerRepo = customerRepo;
    this.serviceRepo = serviceRepo;
    this.appointmentRepo = appointmentRepo;
    this.scheduleRepo = scheduleRepo;
    this.businessRepo = businessRepo;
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

  async createAppointment(input: {
    businessId: number;
    customerId: number;
    startsAt: Date;
    serviceIds: number[];
  }): Promise<Appointment> {
    const { businessId, customerId, startsAt, serviceIds } = input;

    // 1. Get business and timezone
    const business = await this.businessRepo.findById(businessId);
    if (!business) {
      throw new BookingError('SERVICE_UNAVAILABLE', 'Business not found.');
    }

    // 2. Get and validate services
    if (serviceIds.length === 0) {
      throw new BookingError('SERVICE_UNAVAILABLE', 'No services specified.');
    }
    const services = await this.serviceRepo.findByIds(serviceIds);
    if (services.length !== serviceIds.length || services.some(s => !s.isActive)) {
      throw new BookingError('SERVICE_UNAVAILABLE', 'One or more selected services are unavailable.');
    }

    // 3. Compute duration and endsAt
    const totalDuration = services.reduce((acc, s) => acc + s.durationMinutes, 0);
    const endsAt = new Date(startsAt.getTime() + totalDuration * 60 * 1000);

    // 4. Validate against operating hours (local business time)
    const { weekday, timeStr: startTimeStr } = getLocalTimeInTimezone(startsAt, business.timezone);
    const { weekday: endWeekday, timeStr: endTimeStr } = getLocalTimeInTimezone(endsAt, business.timezone);

    const schedule = await this.scheduleRepo.findByBusinessIdAndWeekday(businessId, weekday);
    if (!schedule) {
      throw new BookingError('OUTSIDE_BUSINESS_HOURS', 'Proposed time is outside business hours.');
    }

    if (
      weekday !== endWeekday ||
      startTimeStr < schedule.startTime ||
      endTimeStr > schedule.endTime
    ) {
      throw new BookingError('OUTSIDE_BUSINESS_HOURS', 'Proposed time is outside business hours.');
    }

    // 5. Check for overlaps with confirmed/pending appointments
    const overlapping = await this.appointmentRepo.findOverlapping(businessId, startsAt, endsAt);
    const activeOverlaps = overlapping.filter(
      app => app.status === 'confirmed' || app.status === 'pending'
    );
    if (activeOverlaps.length > 0) {
      throw new BookingError('SLOT_OVERLAP', 'Proposed slot overlaps with an existing appointment.');
    }

    // 6. Create appointment and services atomically
    const servicesInput = services.map(s => ({
      serviceId: s.id,
      priceAtBooking: s.price,
      durationMinutes: s.durationMinutes,
    }));

    return await this.appointmentRepo.createWithServices(
      {
        businessId,
        customerId,
        status: 'pending',
        startsAt,
        endsAt,
      },
      servicesInput
    );
  }
}

