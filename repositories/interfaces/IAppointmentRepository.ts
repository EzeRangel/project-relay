import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { appointments } from '../../db/schema';

export type Appointment = InferSelectModel<typeof appointments>;
export type NewAppointment = InferInsertModel<typeof appointments>;
export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show';

export interface AppointmentServiceInput {
  serviceId: number;
  priceAtBooking: number;
  durationMinutes: number;
}

export interface IAppointmentRepository {
  create(data: NewAppointment): Promise<Appointment>;
  createWithServices(data: NewAppointment, services: AppointmentServiceInput[]): Promise<Appointment>;
  findOverlapping(businessId: number, startsAt: Date, endsAt: Date): Promise<Appointment[]>;
  findUpcomingConfirmed(businessId: number, startsAt: Date, endsAt: Date): Promise<Appointment[]>;
  updateStatus(id: number, status: AppointmentStatus): Promise<Appointment>;
  findById(id: number): Promise<Appointment | null>;
}
