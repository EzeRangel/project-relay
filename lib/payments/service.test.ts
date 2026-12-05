import { beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import {
  businesses,
  chargeDrafts,
  charges,
  commitments,
  payments,
  webhookEvents,
} from '../../db/schema';
import { DrizzleChargeRepository } from '../../repositories/drizzle/DrizzleChargeRepository';
import { DrizzleCommitmentRepository } from '../../repositories/drizzle/DrizzleCommitmentRepository';
import { DrizzlePaymentRepository } from '../../repositories/drizzle/DrizzlePaymentRepository';
import { DrizzleWebhookEventRepository } from '../../repositories/drizzle/DrizzleWebhookEventRepository';
import { drizzlePaymentsTransaction } from '../../repositories/drizzle/drizzlePaymentsTransaction';
import { FakePeyClient } from '../pey';
import { parsePeyWebhook, type PeyPaymentEvent } from '../pey/webhook';
import captured from '../../test/fixtures/pey/codi.pn.payment_received.json';
import { PaymentsService } from './service';

neonTesting();

const CLIENT_PHONE = '6691234567';

describe('PaymentsService Integration Tests', () => {
  let dbClient: ReturnType<typeof drizzle>;
  let commitmentRepo: DrizzleCommitmentRepository;
  let chargeRepo: DrizzleChargeRepository;
  let paymentRepo: DrizzlePaymentRepository;
  let webhookEventRepo: DrizzleWebhookEventRepository;
  let businessId: number;
  let pey: FakePeyClient;
  let notifyOwner: Mock<(text: string) => Promise<void>>;
  let service: PaymentsService;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    commitmentRepo = new DrizzleCommitmentRepository(dbClient);
    chargeRepo = new DrizzleChargeRepository(dbClient);
    paymentRepo = new DrizzlePaymentRepository(dbClient);
    webhookEventRepo = new DrizzleWebhookEventRepository(dbClient);

    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Payments Test Salon' })
      .returning();
    businessId = business.id;
  });

  beforeEach(async () => {
    await dbClient.delete(payments);
    await dbClient.delete(webhookEvents);
    await dbClient.delete(charges);
    await dbClient.delete(chargeDrafts);
    await dbClient.delete(commitments);

    pey = new FakePeyClient();
    notifyOwner = vi.fn(async () => undefined);
    service = new PaymentsService({
      pey,
      chargeRepository: chargeRepo,
      transaction: drizzlePaymentsTransaction(dbClient),
      notifyOwner,
    });
  });

  function newCommitment(overrides: Record<string, unknown> = {}) {
    return commitmentRepo.create({
      businessId,
      clientName: 'Ana Gómez',
      clientPhone: CLIENT_PHONE,
      service: 'Acrílicas',
      scheduledAt: new Date(Date.UTC(2026, 11, 10, 17, 0)),
      totalAmountCents: 45000,
      depositAmountCents: 15000,
      status: 'awaiting_deposit',
      ...overrides,
    });
  }

  function newPushCharge(
    commitmentId: number | null,
    peyTransactionId: string,
    overrides: Record<string, unknown> = {}
  ) {
    return chargeRepo.create({
      commitmentId,
      method: 'codi_pn',
      amountCents: 15000,
      chargedAmountCents: 1,
      concept: 'Anticipo Acrilicas',
      peyChargeId: '12345678901234567890',
      peyTransactionId,
      status: 'pending',
      expiresAt: new Date(Date.now() + 360_000),
      ...overrides,
    });
  }

  function pushEvent(transactionId: string, overrides: Partial<PeyPaymentEvent> = {}): PeyPaymentEvent {
    return {
      type: 'codi.pn.payment_received',
      transactionId,
      amountCents: 1,
      datePaid: new Date('2026-12-05T04:29:02Z'),
      concept: 'Anticipo Acrilicas',
      payload: { type: 'codi.pn.payment_received', transactionId },
      ...overrides,
    };
  }

  it('records a push payment, marks the charge paid and advances the commitment by the business amount', async () => {
    const commitment = await newCommitment();
    const charge = await newPushCharge(commitment.id, 'txn-1');

    const result = await service.handleWebhook('wh-1', pushEvent('txn-1'));

    expect(result).toMatchObject({ status: 'recorded' });
    const stored = await paymentRepo.findByChargeId(charge.id);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      transactionId: 'txn-1',
      amountCents: 1,
      source: 'webhook',
    });

    expect((await chargeRepo.findById(charge.id))?.status).toBe('paid');
    expect(await commitmentRepo.findById(commitment.id)).toMatchObject({
      paidAmountCents: 15000,
      status: 'confirmed',
    });
    expect(notifyOwner).toHaveBeenCalledWith(
      '✅ Ana Gómez pagó $150. Lugar apartado para jue 10 dic, 5:00 pm. Folio 12345678901234567890.'
    );
  });

  it('ignores a duplicate webhook delivery without moving the balance twice', async () => {
    const commitment = await newCommitment();
    await newPushCharge(commitment.id, 'txn-1');

    const first = await service.handleWebhook('wh-1', pushEvent('txn-1'));
    const duplicate = await service.handleWebhook('wh-1', pushEvent('txn-1'));

    expect(first).toMatchObject({ status: 'recorded' });
    expect(duplicate).toEqual({ status: 'duplicate', reason: 'webhook' });
    expect(await commitmentRepo.findById(commitment.id)).toMatchObject({ paidAmountCents: 15000 });
    expect(notifyOwner).toHaveBeenCalledTimes(1);
  });

  it('deduplicates by transaction even when the webhook id changes', async () => {
    const commitment = await newCommitment();
    await newPushCharge(commitment.id, 'txn-1');

    await service.handleWebhook('wh-1', pushEvent('txn-1'));
    const duplicate = await service.handleWebhook('wh-2', pushEvent('txn-1'));

    expect(duplicate).toEqual({ status: 'duplicate', reason: 'payment' });
    expect(await commitmentRepo.findById(commitment.id)).toMatchObject({ paidAmountCents: 15000 });
    expect(notifyOwner).toHaveBeenCalledTimes(1);
  });

  it('deduplicates when polling records first and the webhook arrives later', async () => {
    const commitment = await newCommitment();
    const push = await pey.createPushCharge({
      amountCents: 1,
      phoneNumber: CLIENT_PHONE,
      concept: 'Anticipo Acrilicas',
    });
    await newPushCharge(commitment.id, push.transactionId);
    pey.pay(push.transactionId, new Date('2026-12-05T04:29:02Z'));

    const polled = await service.refreshPendingPayments();
    const late = await service.handleWebhook('wh-late', pushEvent(push.transactionId));

    expect(polled).toEqual({ checked: 1, recorded: 1, expired: 0 });
    expect(late).toEqual({ status: 'duplicate', reason: 'payment' });
    expect(await commitmentRepo.findById(commitment.id)).toMatchObject({ paidAmountCents: 15000 });
    expect(notifyOwner).toHaveBeenCalledTimes(1);
    expect((await paymentRepo.findByChargeId((await chargeRepo.findByPeyTransactionId(push.transactionId))!.id))[0]).toMatchObject({
      source: 'polling',
    });
  });

  it('marks a pending push expired when its expiry passed without a payment', async () => {
    const commitment = await newCommitment();
    const push = await pey.createPushCharge({
      amountCents: 1,
      phoneNumber: CLIENT_PHONE,
      concept: 'Anticipo Acrilicas',
    });
    const charge = await newPushCharge(commitment.id, push.transactionId, {
      expiresAt: new Date(Date.now() - 1000),
    });

    const result = await service.refreshPendingPayments();

    expect(result).toEqual({ checked: 1, recorded: 0, expired: 1 });
    expect((await chargeRepo.findById(charge.id))?.status).toBe('expired');
    expect(await paymentRepo.findByChargeId(charge.id)).toEqual([]);
  });

  it('records a reusable QR payment without touching a commitment or notifying the owner', async () => {
    const charge = await chargeRepo.create({
      commitmentId: null,
      method: 'codi_qr',
      amountCents: 1,
      chargedAmountCents: 1,
      concept: 'Demo Relay',
      peyChargeId: 'qr-1',
      status: 'pending',
      expiresAt: null,
    });

    const result = await service.handleWebhook('wh-qr-1', {
      type: 'codi.qr.payment_received',
      transactionId: 'txn-qr-1',
      amountCents: 1,
      datePaid: new Date('2026-12-05T04:29:02Z'),
      concept: 'Demo Relay',
      codiQrId: 'qr-1',
      payload: { type: 'codi.qr.payment_received' },
    });

    expect(result).toMatchObject({ status: 'recorded', commitment: null, ownerMessage: null });
    expect((await chargeRepo.findById(charge.id))?.status).toBe('pending');
    expect(await paymentRepo.findByChargeId(charge.id)).toHaveLength(1);
    expect(notifyOwner).not.toHaveBeenCalled();
  });

  it('accepts several payments against the same reusable QR', async () => {
    await chargeRepo.create({
      commitmentId: null,
      method: 'codi_qr',
      amountCents: 1,
      chargedAmountCents: 1,
      concept: 'Demo Relay',
      peyChargeId: 'qr-1',
      status: 'pending',
      expiresAt: null,
    });

    for (const transactionId of ['txn-qr-1', 'txn-qr-2']) {
      await service.handleWebhook(`wh-${transactionId}`, {
        type: 'codi.qr.payment_received',
        transactionId,
        amountCents: 1,
        datePaid: new Date('2026-12-05T04:29:02Z'),
        concept: 'Demo Relay',
        codiQrId: 'qr-1',
        payload: { type: 'codi.qr.payment_received' },
      });
    }

    const all = await paymentRepo.listRecent(10);
    expect(all).toHaveLength(2);
  });

  it('acknowledges an unknown transaction without recording a payment', async () => {
    const result = await service.handleWebhook('wh-unknown', pushEvent('txn-unknown'));

    expect(result).toMatchObject({ status: 'unknown_charge' });
    expect(await paymentRepo.listRecent(10)).toEqual([]);
    expect(await webhookEventRepo.findById('wh-unknown')).not.toBeNull();
  });

  it('never persists the payer CLABE or tracking key from the captured payload', async () => {
    const event = parsePeyWebhook(captured.body);
    expect(event).not.toBeNull();

    await service.handleWebhook(captured.headers['webhook-id'], event!);

    const stored = await webhookEventRepo.findById(captured.headers['webhook-id']);
    const json = JSON.stringify(stored?.payload);

    expect(json).not.toContain('clabe');
    expect(json).not.toContain('trackingKey');
    expect(json).not.toContain('[redacted 18 chars]');
  });
});
