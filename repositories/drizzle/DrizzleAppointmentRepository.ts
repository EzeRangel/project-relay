import { eq, and, lt, gt, gte, sql } from 'drizzle-orm';
import { appointments, appointmentServices } from '../../db/schema';
import {
  IAppointmentRepository,
  Appointment,
  NewAppointment,
  AppointmentStatus,
  AppointmentServiceInput,
} from '../interfaces/IAppointmentRepository';

export class DrizzleAppointmentRepository implements IAppointmentRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async create(data: NewAppointment): Promise<Appointment> {
    const result = await this.db.insert(appointments).values(data).returning();
    return result[0];
  }

  async createWithServices(
    data: NewAppointment,
    servicesInput: AppointmentServiceInput[]
  ): Promise<Appointment> {
    return await this.db.transaction(async (tx: any) => {
      const [appointment] = await tx.insert(appointments).values(data).returning();

      if (servicesInput.length > 0) {
        const servicesToInsert = servicesInput.map((service) => ({
          appointmentId: appointment.id,
          serviceId: service.serviceId,
          priceAtBooking: service.priceAtBooking,
          durationMinutes: service.durationMinutes,
        }));
        await tx.insert(appointmentServices).values(servicesToInsert);
      }

      return appointment;
    });
  }

  async findOverlapping(
    businessId: number,
    startsAt: Date,
    endsAt: Date
  ): Promise<Appointment[]> {
    // Overlap condition: startsAt < endsAtInput AND endsAt > startsAtInput
    return await this.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.businessId, businessId),
          lt(appointments.startsAt, endsAt),
          gt(appointments.endsAt, startsAt)
        )
      );
  }

  async findUpcomingConfirmed(
    businessId: number,
    startsAt: Date,
    endsAt: Date
  ): Promise<Appointment[]> {
    return await this.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.businessId, businessId),
          eq(appointments.status, 'confirmed'),
          gte(appointments.startsAt, startsAt),
          lt(appointments.startsAt, endsAt)
        )
      );
  }

  async updateStatus(id: number, status: AppointmentStatus): Promise<Appointment> {
    const updateData: Partial<NewAppointment> = {
      status,
      updatedAt: new Date(),
    };

    if (status === 'confirmed') {
      updateData.confirmedAt = new Date();
    } else if (status === 'cancelled') {
      updateData.cancelledAt = new Date();
    } else if (status === 'completed') {
      updateData.completedAt = new Date();
    }

    const result = await this.db
      .update(appointments)
      .set(updateData)
      .where(eq(appointments.id, id))
      .returning();

    return result[0];
  }

  async findById(id: number): Promise<Appointment | null> {
    const result = await this.db
      .select()
      .from(appointments)
      .where(eq(appointments.id, id))
      .limit(1);

    return result[0] || null;
  }
}
