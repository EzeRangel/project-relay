import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleAppointmentRepository } from './DrizzleAppointmentRepository';
import { businesses, customers, services, appointmentServices } from '../../db/schema';
import { eq } from 'drizzle-orm';

const dbConfig = neonTesting();

describe('DrizzleAppointmentRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzleAppointmentRepository;
  let testBusinessId: number;
  let testCustomerId: number;
  let testServiceId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleAppointmentRepository(dbClient);

    // Fetch the seeded business
    const businessList = await dbClient.select().from(businesses).limit(1);
    if (businessList.length === 0) {
      // If not seeded, insert a test business
      const [inserted] = await dbClient.insert(businesses).values({
        name: 'Test Salon',
        timezone: 'America/Mazatlan',
      }).returning();
      testBusinessId = inserted.id;
    } else {
      testBusinessId = businessList[0].id;
    }

    // Insert a test customer
    const [customer] = await dbClient.insert(customers).values({
      businessId: testBusinessId,
      name: 'Test Customer',
      phone: '+526691234567',
    }).returning();
    testCustomerId = customer.id;

    // Fetch or insert a service
    const serviceList = await dbClient.select().from(services).limit(1);
    if (serviceList.length === 0) {
      const [inserted] = await dbClient.insert(services).values({
        businessId: testBusinessId,
        name: 'Test Service',
        price: 15000,
        durationMinutes: 30,
        isActive: true,
      }).returning();
      testServiceId = inserted.id;
    } else {
      testServiceId = serviceList[0].id;
    }
  });

  it('should create an appointment', async () => {
    const startsAt = new Date('2026-07-10T10:00:00');
    const endsAt = new Date('2026-07-10T10:30:00');

    const appointment = await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      status: 'pending',
      startsAt,
      endsAt,
    });

    expect(appointment.id).toBeDefined();
    expect(appointment.status).toBe('pending');
    expect(appointment.startsAt.toISOString()).toBe(startsAt.toISOString());
  });

  it('should create an appointment with services in a transaction', async () => {
    const startsAt = new Date('2026-07-11T12:00:00');
    const endsAt = new Date('2026-07-11T12:45:00');

    const appointment = await repo.createWithServices(
      {
        businessId: testBusinessId,
        customerId: testCustomerId,
        status: 'pending',
        startsAt,
        endsAt,
      },
      [
        {
          serviceId: testServiceId,
          priceAtBooking: 15000,
          durationMinutes: 30,
        },
      ]
    );

    expect(appointment.id).toBeDefined();

    // Verify services are inserted
    const appServices = await dbClient
      .select()
      .from(appointmentServices)
      .where(eq(appointmentServices.appointmentId, appointment.id));

    expect(appServices.length).toBe(1);
    expect(appServices[0].serviceId).toBe(testServiceId);
    expect(appServices[0].priceAtBooking).toBe(15000);
  });

  it('should update appointment status', async () => {
    const startsAt = new Date('2026-07-12T14:00:00');
    const endsAt = new Date('2026-07-12T14:30:00');

    const appointment = await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      status: 'pending',
      startsAt,
      endsAt,
    });

    const updated = await repo.updateStatus(appointment.id, 'confirmed');
    expect(updated.status).toBe('confirmed');
  });

  it('should find overlapping appointments including pending/confirmed/cancelled', async () => {
    const startsAt = new Date('2026-07-13T10:00:00');
    const endsAt = new Date('2026-07-13T11:00:00');

    // Create a base appointment from 10:00 to 11:00
    await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      status: 'confirmed',
      startsAt,
      endsAt,
    });

    // Check overlap: completely inside (10:15 - 10:45)
    const overlap1 = await repo.findOverlapping(
      testBusinessId,
      new Date('2026-07-13T10:15:00'),
      new Date('2026-07-13T10:45:00')
    );
    expect(overlap1.length).toBe(1);

    // Check overlap: start before, end during (09:30 - 10:30)
    const overlap2 = await repo.findOverlapping(
      testBusinessId,
      new Date('2026-07-13T09:30:00'),
      new Date('2026-07-13T10:30:00')
    );
    expect(overlap2.length).toBe(1);

    // Check overlap: back-to-back start (11:00 - 12:00) should NOT overlap
    const overlap3 = await repo.findOverlapping(
      testBusinessId,
      new Date('2026-07-13T11:00:00'),
      new Date('2026-07-13T12:00:00')
    );
    expect(overlap3.length).toBe(0);
  });

  it('should find upcoming confirmed appointments', async () => {
    const startsAt = new Date('2026-07-14T09:00:00');
    const endsAt = new Date('2026-07-14T09:30:00');

    // Confirmed appointment
    await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      status: 'confirmed',
      startsAt,
      endsAt,
    });

    // Pending appointment (should be ignored by findUpcomingConfirmed)
    await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      status: 'pending',
      startsAt: new Date('2026-07-14T10:00:00'),
      endsAt: new Date('2026-07-14T10:30:00'),
    });

    const confirmedList = await repo.findUpcomingConfirmed(
      testBusinessId,
      new Date('2026-07-14T00:00:00'),
      new Date('2026-07-14T23:59:59')
    );

    expect(confirmedList.length).toBe(1);
    expect(confirmedList[0].status).toBe('confirmed');
  });
});
