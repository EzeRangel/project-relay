import { pgTable, serial, text, timestamp, boolean, integer, time, unique, jsonb, index } from 'drizzle-orm/pg-core';

export const businesses = pgTable('businesses', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone'),
  whatsappPhoneNumber: text('whatsapp_phone_number'),
  timezone: text('timezone').default('America/Mazatlan').notNull(),
  address: text('address'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const businessSchedules = pgTable('business_schedules', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .references(() => businesses.id, { onDelete: 'cascade' })
    .notNull(),
  weekday: integer('weekday').notNull(), // 0 = Domingo, 1 = Lunes, etc.
  startTime: time('start_time').notNull(),
  endTime: time('end_time').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  unique('business_weekday_unique').on(table.businessId, table.weekday)
]);

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .references(() => businesses.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description'),
  price: integer('price').notNull(), // precio en centavos
  durationMinutes: integer('duration_minutes').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .references(() => businesses.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name'),
  phone: text('phone').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  unique('business_customer_phone_unique').on(table.businessId, table.phone)
]);

export const appointments = pgTable('appointments', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .references(() => businesses.id, { onDelete: 'cascade' })
    .notNull(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status', { enum: ['pending', 'confirmed', 'cancelled', 'completed', 'no_show'] })
    .default('pending')
    .notNull(),
  startsAt: timestamp('starts_at').notNull(),
  endsAt: timestamp('ends_at').notNull(),
  notes: text('notes'),
  confirmedAt: timestamp('confirmed_at'),
  cancelledAt: timestamp('cancelled_at'),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appointmentServices = pgTable('appointment_services', {
  id: serial('id').primaryKey(),
  appointmentId: integer('appointment_id')
    .references(() => appointments.id, { onDelete: 'cascade' })
    .notNull(),
  serviceId: integer('service_id')
    .references(() => services.id, { onDelete: 'cascade' })
    .notNull(),
  priceAtBooking: integer('price_at_booking').notNull(), // Precio cobrado en centavos
  durationMinutes: integer('duration_minutes').notNull(), // Duración reservada en minutos
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const businessSettings = pgTable('business_settings', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .references(() => businesses.id, { onDelete: 'cascade' })
    .notNull(),
  defaultReminderHours: integer('default_reminder_hours').default(24).notNull(),
  greetingMessage: text('greeting_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  unique('business_settings_business_unique').on(table.businessId)
]);

export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .references(() => businesses.id, { onDelete: 'cascade' })
    .notNull(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  currentState: text('current_state').default('START').notNull(), // START, SERVICE, DATE, TIME, CONFIRMATION, BOOKED, HUMAN
  stateData: jsonb('state_data'), // Almacena datos temporales de la reserva en progreso
  status: text('status', { enum: ['active', 'closed'] }).default('active').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  unique('business_customer_active_conversation_unique').on(table.businessId, table.customerId, table.status)
]);

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  senderType: text('sender_type', { enum: ['customer', 'bot', 'human'] }).notNull(),
  content: text('content').notNull(),
  whatsappMessageId: text('whatsapp_message_id').unique(), // ID de WhatsApp/Kapso para control de duplicados
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const jobs = pgTable('jobs', {
  id: serial('id').primaryKey(),
  type: text('type').notNull(), // E.g., 'appointment.reminder', 'appointment.followup'
  payload: jsonb('payload').notNull(), // Datos específicos del trabajo
  runAt: timestamp('run_at').notNull(), // Cuándo debe ejecutarse
  status: text('status', { enum: ['pending', 'processing', 'completed', 'failed'] })
    .default('pending')
    .notNull(),
  attempts: integer('attempts').default(0).notNull(),
  error: text('error'), // Mensaje de error si falla
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const commitments = pgTable('commitments', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .references(() => businesses.id, { onDelete: 'cascade' })
    .notNull(),
  clientName: text('client_name').notNull(),
  clientPhone: text('client_phone').notNull(), // 10 dígitos
  service: text('service').notNull(),
  scheduledAt: timestamp('scheduled_at').notNull(), // Zona horaria del negocio
  totalAmountCents: integer('total_amount_cents').notNull(),
  depositAmountCents: integer('deposit_amount_cents').default(0).notNull(),
  paidAmountCents: integer('paid_amount_cents').default(0).notNull(), // Caché derivado de payments
  status: text('status', {
    enum: ['draft', 'awaiting_deposit', 'confirmed', 'completed', 'settled', 'cancelled'],
  })
    .default('draft')
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const chargeDrafts = pgTable('charge_drafts', {
  id: serial('id').primaryKey(),
  commitmentId: integer('commitment_id')
    .references(() => commitments.id, { onDelete: 'cascade' })
    .notNull(),
  kind: text('kind', { enum: ['deposit', 'balance'] }).notNull(),
  amountCents: integer('amount_cents').notNull(), // Calculado en código, nunca por el modelo
  concept: text('concept').notNull(),
  status: text('status', { enum: ['pending_owner', 'confirmed', 'rejected', 'executed'] })
    .default('pending_owner')
    .notNull(),
  confirmedByMessageId: text('confirmed_by_message_id'), // Mensaje del dueño que dijo SÍ
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Un cobro es una *solicitud* de pago, no un pago.
 * Puede recibir cero, uno o muchos `payments` (un QR se paga varias veces).
 * Ver docs/adr/0002-cobro-no-es-pago.md
 */
export const charges = pgTable('charges', {
  id: serial('id').primaryKey(),
  draftId: integer('draft_id').references(() => chargeDrafts.id, { onDelete: 'set null' }),
  commitmentId: integer('commitment_id').references(() => commitments.id, { onDelete: 'cascade' }),
  method: text('method', { enum: ['codi_pn', 'codi_qr', 'link'] }).notNull(),
  amountCents: integer('amount_cents').notNull(), // Lo que el cliente debe
  chargedAmountCents: integer('charged_amount_cents').notNull(), // Lo que se envió a Pey
  concept: text('concept').notNull(),
  peyChargeId: text('pey_charge_id'), // codiId (push), id del QR o del link
  peyTransactionId: text('pey_transaction_id'), // Para conciliar el webhook de push
  qrString: text('qr_string'), // Contenido del QR CoDi (solo `codi_qr`)
  qrImage: text('qr_image'), // PNG en base64 que devuelve Pey (solo `codi_qr`)
  status: text('status', { enum: ['pending', 'paid', 'expired', 'failed'] })
    .default('pending')
    .notNull(),
  expiresAt: timestamp('expires_at'), // 360 s en push; null en el QR de demo
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('charges_status_idx').on(table.status),
  index('charges_pey_transaction_id_idx').on(table.peyTransactionId),
  index('charges_pey_charge_id_idx').on(table.peyChargeId),
]);

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  chargeId: integer('charge_id')
    .references(() => charges.id, { onDelete: 'cascade' })
    .notNull(),
  transactionId: text('transaction_id').notNull().unique(), // ULID de Pey: clave de idempotencia
  amountCents: integer('amount_cents').notNull(),
  datePaid: timestamp('date_paid').notNull(),
  source: text('source', { enum: ['webhook', 'polling'] }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('payments_charge_id_idx').on(table.chargeId),
]);

export const webhookEvents = pgTable('webhook_events', {
  webhookId: text('webhook_id').primaryKey(), // webhook-id de Pey / id de Kapso
  source: text('source', { enum: ['pey', 'kapso'] }).notNull(),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(), // Solo campos permitidos: nunca metadata.clabe
  receivedAt: timestamp('received_at').defaultNow().notNull(),
});

