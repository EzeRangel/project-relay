import { beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import {
  businesses,
  chargeDrafts,
  charges,
  commitments,
  conversations,
  customers,
  messages,
  payments,
  webhookEvents,
} from '../../db/schema';
import { DrizzleChargeDraftRepository } from '../../repositories/drizzle/DrizzleChargeDraftRepository';
import { DrizzleChargeRepository } from '../../repositories/drizzle/DrizzleChargeRepository';
import { DrizzleCommitmentRepository } from '../../repositories/drizzle/DrizzleCommitmentRepository';
import { DrizzleDemoRepository } from '../../repositories/drizzle/DrizzleDemoRepository';
import { DrizzlePaymentRepository } from '../../repositories/drizzle/DrizzlePaymentRepository';
import { drizzlePaymentsTransaction } from '../../repositories/drizzle/drizzlePaymentsTransaction';
import { CommitmentsService } from '../commitments/service';
import { PaymentsService, type RefreshPaymentsResult } from '../payments/service';
import { FakePeyClient } from '../pey';
import { createConsoleAgent } from './console';
import { DEMO_QR_AMOUNT_CENTS, DemoService } from './service';

neonTesting();

const OWNER_PHONE = '525550109876';
const RESET_TOKEN = 'demo-reset-token-for-tests';
const TIME_ZONE = 'America/Mazatlan';

describe('DemoService Integration Tests', () => {
  let dbClient: ReturnType<typeof drizzle>;
  let businessId: number;
  /** The owner's real business: the demo must never read or change it. */
  let otherBusinessId: number;
  let chargeRepo: DrizzleChargeRepository;
  let commitmentRepo: DrizzleCommitmentRepository;
  let paymentRepo: DrizzlePaymentRepository;
  let commitmentsService: CommitmentsService;
  let pey: FakePeyClient;
  let paymentsService: PaymentsService;
  let refresh: Mock<() => Promise<RefreshPaymentsResult>>;
  let clock: Date;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    chargeRepo = new DrizzleChargeRepository(dbClient);
    commitmentRepo = new DrizzleCommitmentRepository(dbClient);
    paymentRepo = new DrizzlePaymentRepository(dbClient);
    commitmentsService = new CommitmentsService({
      commitmentRepository: commitmentRepo,
      chargeDraftRepository: new DrizzleChargeDraftRepository(dbClient),
      chargeRepository: chargeRepo,
    });

    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Demo Test Salon', timezone: TIME_ZONE })
      .returning();
    businessId = business.id;

    const [other] = await dbClient
      .insert(businesses)
      .values({ name: 'Owner Real Salon', timezone: TIME_ZONE })
      .returning();
    otherBusinessId = other.id;
  });

  beforeEach(async () => {
    await dbClient.delete(payments);
    await dbClient.delete(webhookEvents);
    await dbClient.delete(charges);
    await dbClient.delete(chargeDrafts);
    await dbClient.delete(commitments);
    await dbClient.delete(messages);
    await dbClient.delete(conversations);
    await dbClient.delete(customers);

    clock = new Date('2026-12-07T18:00:00Z');
    pey = new FakePeyClient();
    paymentsService = new PaymentsService({
      pey,
      chargeRepository: chargeRepo,
      transaction: drizzlePaymentsTransaction(dbClient),
    });
    refresh = vi.fn(async () => ({ checked: 0, recorded: 0, expired: 0 }));
  });

  function demo(overrides: { resetToken?: string } = {}) {
    return new DemoService({
      businessId,
      ownerPhone: OWNER_PHONE,
      timeZone: TIME_ZONE,
      pey,
      chargeRepository: chargeRepo,
      demoRepository: new DrizzleDemoRepository(dbClient),
      commitments: commitmentsService,
      payments: { refreshPendingPayments: refresh },
      consoleAgent: createConsoleAgent({
        ownerPhone: OWNER_PHONE,
        commitments: commitmentsService,
        timeZone: TIME_ZONE,
        now: () => clock,
      }),
      resetToken: 'resetToken' in overrides ? overrides.resetToken : RESET_TOKEN,
      now: () => clock,
    });
  }

  function qrPayment(codiQrId: string, transactionId: string) {
    return paymentsService.handleWebhook(`wh-${transactionId}`, {
      type: 'codi.qr.payment_received',
      transactionId,
      amountCents: DEMO_QR_AMOUNT_CENTS,
      datePaid: new Date('2026-12-07T18:00:05Z'),
      concept: 'Demo Relay',
      codiQrId,
      payload: { type: 'codi.qr.payment_received' },
    });
  }

  function newCommitment(overrides: Record<string, unknown> = {}) {
    return commitmentRepo.create({
      businessId,
      clientName: 'Ana Gómez',
      clientPhone: '6691234567',
      service: 'Acrílicas',
      scheduledAt: new Date(Date.UTC(2026, 11, 10, 17, 0)),
      totalAmountCents: 45000,
      depositAmountCents: 15000,
      status: 'awaiting_deposit',
      ...overrides,
    });
  }

  /** The owner's real WhatsApp history, in the owner's own business. */
  async function ownerConversation(texts: Array<[sender: 'customer' | 'bot', text: string]>) {
    const [customer] = await dbClient
      .insert(customers)
      .values({ businessId: otherBusinessId, phone: `521${OWNER_PHONE.slice(-10)}` })
      .returning();
    const [conversation] = await dbClient
      .insert(conversations)
      .values({ businessId: otherBusinessId, customerId: customer.id })
      .returning();

    for (const [senderType, content] of texts) {
      await dbClient.insert(messages).values({ conversationId: conversation.id, senderType, content });
    }
  }

  describe('demo QR', () => {
    it('creates the fixed one-cent QR once, with no expiry, and reuses it', async () => {
      const service = demo();

      const first = await service.getDemoQr();
      const second = await service.getDemoQr();

      expect(second.chargeId).toBe(first.chargeId);
      expect(first.amountCents).toBe(1);
      expect(first.qrString).toBeTruthy();

      const created = pey.calls.filter((call) => call.method === 'createQr');
      expect(created).toHaveLength(1);
      expect(created[0].input).toMatchObject({ amountCents: 1, expirationSeconds: 0, generateImage: true });

      const stored = await chargeRepo.findById(first.chargeId);
      expect(stored).toMatchObject({
        method: 'codi_qr',
        commitmentId: null,
        amountCents: 1,
        chargedAmountCents: 1,
        status: 'pending',
        expiresAt: null,
      });
    });

    it('reuses the stored QR across service instances (a new serverless instance)', async () => {
      const first = await demo().getDemoQr();
      const second = await demo().getDemoQr();

      expect(second.chargeId).toBe(first.chargeId);
      expect(pey.calls.filter((call) => call.method === 'createQr')).toHaveLength(1);
    });

    it('replaces a QR stored before its payload was kept', async () => {
      await chargeRepo.create({
        commitmentId: null,
        method: 'codi_qr',
        amountCents: 1,
        chargedAmountCents: 1,
        concept: 'Demo Relay',
        peyChargeId: 'old-qr',
        status: 'pending',
        expiresAt: null,
      });

      const qr = await demo().getDemoQr();

      expect(qr.qrString).toBeTruthy();
      expect(pey.calls.filter((call) => call.method === 'createQr')).toHaveLength(1);
    });
  });

  describe('payments against the demo QR', () => {
    it('shows every payment against the same QR in the feed and keeps the QR payable', async () => {
      const service = demo();
      const qr = await service.getDemoQr();
      const stored = await chargeRepo.findById(qr.chargeId);

      await qrPayment(stored!.peyChargeId!, 'txn-qr-1');
      await qrPayment(stored!.peyChargeId!, 'txn-qr-2');

      const state = await service.getState();

      expect(state.payments).toHaveLength(2);
      expect(state.payments.every((payment) => payment.demoQr)).toBe(true);
      expect(state.payments.every((payment) => payment.amountCents === 1)).toBe(true);
      expect((await chargeRepo.findById(qr.chargeId))?.status).toBe('pending');
      expect((await service.getDemoQr()).chargeId).toBe(qr.chargeId);
    });
  });

  describe('state', () => {
    it('returns commitments without client phones', async () => {
      await newCommitment();

      const state = await demo().getState();

      expect(state.commitments).toHaveLength(1);
      expect(state.commitments[0]).toMatchObject({
        clientName: 'Ana Gómez',
        service: 'Acrílicas',
        totalCents: 45000,
        depositCents: 15000,
        paidCents: 0,
        status: 'awaiting_deposit',
      });
      expect(JSON.stringify(state)).not.toContain('6691234567');
    });

    it('never exposes the owner’s WhatsApp conversation', async () => {
      await ownerConversation([
        ['customer', 'Lucía Herrera, acrílicas mañana a las 2, su cel 555 010 1234'],
        ['bot', 'Anoté: Lucía Herrera · Acrílicas.'],
      ]);

      const state = await demo().getState();

      expect(state).not.toHaveProperty('conversation');
      expect(JSON.stringify(state)).not.toContain('Lucía Herrera');
    });

    it('only shows the demo business, never another business’s clients', async () => {
      await newCommitment({ businessId: otherBusinessId, clientName: 'Clienta Real' });
      await newCommitment();

      const state = await demo().getState();

      expect(state.commitments.map((commitment) => commitment.clientName)).toEqual(['Ana Gómez']);
      expect(JSON.stringify(state)).not.toContain('Clienta Real');
    });

    it('polls Pey at most every 10 seconds, and only while a push is pending', async () => {
      const service = demo();

      await service.getState();
      expect(refresh).not.toHaveBeenCalled();

      const commitment = await newCommitment();
      await chargeRepo.create({
        commitmentId: commitment.id,
        method: 'codi_pn',
        amountCents: 15000,
        chargedAmountCents: 1,
        concept: 'Anticipo Acrilicas',
        peyTransactionId: 'txn-pending',
        status: 'pending',
        expiresAt: new Date(clock.getTime() + 360_000),
      });

      await service.getState();
      clock = new Date(clock.getTime() + 5_000);
      await service.getState();
      expect(refresh).toHaveBeenCalledTimes(1);

      clock = new Date(clock.getTime() + 6_000);
      await service.getState();
      expect(refresh).toHaveBeenCalledTimes(2);
    });

    it('still answers when polling Pey fails', async () => {
      refresh.mockRejectedValueOnce(new Error('Pey is down'));
      const commitment = await newCommitment();
      await chargeRepo.create({
        commitmentId: commitment.id,
        method: 'codi_pn',
        amountCents: 15000,
        chargedAmountCents: 1,
        concept: 'Anticipo Acrilicas',
        peyTransactionId: 'txn-pending',
        status: 'pending',
        expiresAt: new Date(clock.getTime() + 360_000),
      });

      const state = await demo().getState();

      expect(state.commitments).toHaveLength(1);
    });
  });

  describe('jury console', () => {
    it('gives the console agent no hooks, so no declaration can message a client', async () => {
      const consoleAgent = createConsoleAgent({
        ownerPhone: OWNER_PHONE,
        commitments: commitmentsService,
        timeZone: TIME_ZONE,
        now: () => clock,
      });
      const respond = vi.spyOn(consoleAgent, 'respond');
      const service = new DemoService({
        businessId,
        ownerPhone: OWNER_PHONE,
        timeZone: TIME_ZONE,
        pey,
        chargeRepository: chargeRepo,
        demoRepository: new DrizzleDemoRepository(dbClient),
        commitments: commitmentsService,
        payments: { refreshPendingPayments: refresh },
        consoleAgent,
        resetToken: RESET_TOKEN,
        now: () => clock,
      });

      await service.runCommand('declare');
      await service.runCommand('summary');
      await service.runCommand('cancel');

      expect(respond).toHaveBeenCalledTimes(3);
      for (const call of respond.mock.calls) {
        expect(call).toHaveLength(1);
      }
    });

    it('declares the console client without leaving a draft a later "SÍ" could charge', async () => {
      const result = await demo().runCommand('declare');

      expect(result.reply).toContain('Valeria');
      const declared = await commitmentRepo.findByBusinessId(businessId);
      expect(declared).toHaveLength(1);
      expect(declared[0].clientName).toBe('Valeria Ruiz');
      expect(await dbClient.select().from(chargeDrafts)).toEqual([]);
      expect(await commitmentsService.findPendingDraft(businessId)).toBeNull();
      expect(pey.calls).toEqual([]);
    });

    it('never touches the owner’s own pending draft', async () => {
      const owned = await newCommitment({ status: 'draft' });
      const [draft] = await dbClient
        .insert(chargeDrafts)
        .values({ commitmentId: owned.id, kind: 'deposit', amountCents: 15000, concept: 'Anticipo' })
        .returning();

      const service = demo();
      await service.runCommand('declare');
      await service.runCommand('summary');
      await service.runCommand('cancel');

      expect((await commitmentsService.findPendingDraft(businessId))?.draft.id).toBe(draft.id);
    });

    it('answers the weekly summary and cancels the console client', async () => {
      const service = demo();
      await service.runCommand('declare');

      const summary = await service.runCommand('summary');
      const cancelled = await service.runCommand('cancel');

      expect(summary.reply).toContain('Semana del');
      expect(cancelled.reply).toContain('Cancelé la cita de Valeria Ruiz');
      const [valeria] = await commitmentRepo.findByBusinessId(businessId);
      expect(valeria.status).toBe('cancelled');
    });
  });

  describe('reset', () => {
    async function seedDemoData() {
      const service = demo();
      const qr = await service.getDemoQr();
      const stored = await chargeRepo.findById(qr.chargeId);
      await qrPayment(stored!.peyChargeId!, 'txn-qr-reset');
      await newCommitment();
      await ownerConversation([['customer', 'hola']]);
      return { service, qr };
    }

    it('rejects a missing or wrong token and deletes nothing', async () => {
      const { service } = await seedDemoData();

      expect(await service.reset(null)).toEqual({ status: 'forbidden' });
      expect(await service.reset('wrong-token')).toEqual({ status: 'forbidden' });

      expect(await commitmentRepo.findByBusinessId(businessId)).toHaveLength(1);
      expect(await paymentRepo.listRecent(10)).toHaveLength(1);
    });

    it('is disabled when no reset token is configured', async () => {
      await seedDemoData();
      const service = demo({ resetToken: undefined });

      expect(await service.reset(RESET_TOKEN)).toEqual({ status: 'disabled' });
      expect(await service.reset('')).toEqual({ status: 'disabled' });
      expect(await commitmentRepo.findByBusinessId(businessId)).toHaveLength(1);
    });

    it('clears demo data with the token but keeps the demo QR payable', async () => {
      const { service, qr } = await seedDemoData();

      const result = await service.reset(RESET_TOKEN);

      expect(result).toEqual({ status: 'reset', commitments: 1, payments: 1 });
      expect(await commitmentRepo.findByBusinessId(businessId)).toEqual([]);
      expect(await paymentRepo.listRecent(10)).toEqual([]);
      expect((await chargeRepo.findById(qr.chargeId))?.status).toBe('pending');
      expect((await service.getDemoQr()).chargeId).toBe(qr.chargeId);
    });

    it('never touches the owner’s business or WhatsApp history', async () => {
      const { service } = await seedDemoData();
      await newCommitment({ businessId: otherBusinessId, clientName: 'Clienta Real' });

      await service.reset(RESET_TOKEN);

      expect(await commitmentRepo.findByBusinessId(otherBusinessId)).toHaveLength(1);
      expect(await dbClient.select().from(messages)).toHaveLength(1);
    });
  });
});
