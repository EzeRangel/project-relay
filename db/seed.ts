import { db } from './index.ts';
import { businesses, businessSchedules, services, businessSettings, jobs } from './schema.ts';

async function main() {
  console.log("🌱 Seeding database...");
  try {
    // Clean existing data in reverse order of relationships
    console.log("Cleaning existing database data...");
    await db.delete(jobs);
    await db.delete(businessSettings);
    await db.delete(businessSchedules);
    await db.delete(services);
    await db.delete(businesses);

    // 1. Insert the first business
    const [insertedBusiness] = await db.insert(businesses).values({
      name: "Relay Nail Salon",
      phone: "+526691234567",
      whatsappPhoneNumber: "+526691234567",
      timezone: "America/Mazatlan",
      address: "Av. del Mar 100, Mazatlán, Sinaloa",
      isActive: true
    }).returning();

    console.log("Inserted business:", insertedBusiness);

    // 2. Insert schedules
    const schedules = [
      { businessId: insertedBusiness.id, weekday: 1, startTime: "10:00:00", endTime: "18:00:00" }, // Lunes
      { businessId: insertedBusiness.id, weekday: 2, startTime: "10:00:00", endTime: "18:00:00" }, // Martes
      { businessId: insertedBusiness.id, weekday: 4, startTime: "10:00:00", endTime: "16:00:00" }, // Jueves
      { businessId: insertedBusiness.id, weekday: 5, startTime: "10:00:00", endTime: "18:00:00" }, // Viernes
      { businessId: insertedBusiness.id, weekday: 6, startTime: "10:00:00", endTime: "18:00:00" }  // Sábado
    ];

    const insertedSchedules = await db.insert(businessSchedules).values(schedules).returning();
    console.log(`Inserted ${insertedSchedules.length} schedules.`);

    // 3. Insert services
    const servicesToInsert = [
      {
        businessId: insertedBusiness.id,
        name: "Gel",
        durationMinutes: 30,
        price: 12000, // $120.00
        description: "Aplicación de esmalte en gel semipermanente con secado en lámpara LED.",
        isActive: true
      },
      {
        businessId: insertedBusiness.id,
        name: "Retiro",
        durationMinutes: 45,
        price: 12000, // $120.00
        description: "Retiro cuidadoso de gel o acrílico sin dañar la uña natural.",
        isActive: true
      },
      {
        businessId: insertedBusiness.id,
        name: "Acrílicas",
        durationMinutes: 60,
        price: 20000, // $200.00
        description: "Set completo de uñas acrílicas esculpidas o con tips, incluye limado y esmaltado básico.",
        isActive: true
      },
      {
        businessId: insertedBusiness.id,
        name: "Pedicure",
        durationMinutes: 90,
        price: 35000, // $350.00
        description: "Tratamiento completo para pies: recorte, limado, remoción de cutícula, exfoliación y masaje.",
        isActive: true
      }
    ];

    const insertedServices = await db.insert(services).values(servicesToInsert).returning();
    console.log(`Inserted ${insertedServices.length} services.`);

    // 4. Insert business settings
    const [insertedSettings] = await db.insert(businessSettings).values({
      businessId: insertedBusiness.id,
      defaultReminderHours: 24,
      greetingMessage: "¡Hola! Bienvenido a Relay Nail Salon. Soy tu asistente virtual de WhatsApp. ¿En qué te puedo ayudar hoy? Puedes preguntar por nuestros servicios, consultar horarios o agendar una cita directamente."
    }).returning();
    console.log("Inserted business settings:", insertedSettings);

    console.log("🌱 Seeding completed successfully!");
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  }
}

main();
