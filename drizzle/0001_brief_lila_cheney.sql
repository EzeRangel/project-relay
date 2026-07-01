ALTER TABLE "businesses" ADD COLUMN "whatsapp_phone_number" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "timezone" text DEFAULT 'America/Mazatlan' NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;