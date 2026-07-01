import { db } from './index.ts';
import { businesses, businessSchedules } from './schema.ts';

async function main() {
  console.log("🌱 Seeding database...");
  try {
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
    console.log("🌱 Seeding completed successfully!");
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  }
}

main();
