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
import { DrizzleChargeDraftRepository } from '../../repositories/drizzle/DrizzleChargeDraftRepository';
import { DrizzleChargeRepository } from '../../repositories/drizzle/DrizzleChargeRepository';
import { DrizzleCommitmentRepository } from '../../repositories/drizzle/DrizzleCommitmentRepository';
import { DrizzlePaymentRepository } from '../../repositories/drizzle/DrizzlePaymentRepository';
import { DrizzleWebhookEventRepository } from '../../repositories/drizzle/DrizzleWebhookEventRepository';
import { drizzlePaymentsTransaction } from '../../repositories/drizzle/drizzlePaymentsTransaction';
import { FakePeyClient } from '../pey';
import { parsePeyWebhook, type PeyPaymentEvent } from '../pey/webhook';
import captured from '../../test/fixtures/pey/codi.pn.payment_received.json';
import { CommitmentsService } from '../commitments/service';
import { KapsoError } from '../kapso/client';
import {
  createClientNotifier,
  type ClientConfirmation,
  type ClientNotifyResult,
} from '../notifications/clientNotifier';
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
  let notifyClient: Mock<(input: ClientConfirmation) => Promise<ClientNotifyResult>>;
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
    notifyClient = vi.fn(async () => ({ status: 'sent', messageId: 'wamid.client' }) as const);
    service = buildService();
  });

  function buildService(overrides: Partial<ConstructorParameters<typeof PaymentsService>[0]> = {}) {
    return new PaymentsService({
      pey,
      chargeRepository: chargeRepo,
      transaction: drizzlePaymentsTransaction(dbClient),
      notifyOwner,
      notifyClient,
      ...overrides,
    });
  }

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

  describe('underpayments', () => {
    it('records a push paid for less than charged without confirming the commitment', async () => {
      const commitment = await newCommitment();
      const charge = await newPushCharge(commitment.id, 'txn-short', {
        amountCents: 15000,
        chargedAmountCents: 15000,
      });

      const result = await service.handleWebhook(
        'wh-short',
        pushEvent('txn-short', { amountCents: 1 })
      );

      expect(result).toMatchObject({ status: 'recorded', clientConfirmation: null });
      expect(await paymentRepo.findByChargeId(charge.id)).toHaveLength(1);
      expect((await chargeRepo.findById(charge.id))?.status).toBe('failed');
      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({
        paidAmountCents: 0,
        status: 'awaiting_deposit',
      });
      expect(notifyOwner).toHaveBeenCalledWith(
        '⚠️ Ana Gómez pagó $0.01 de $150. El lugar sigue sin apartar.'
      );
      expect(notifyClient).not.toHaveBeenCalled();
    });

    it('still confirms when the transfer matches the demo amount sent to Pey', async () => {
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-demo', { chargedAmountCents: 1 });

      await service.handleWebhook('wh-demo', pushEvent('txn-demo', { amountCents: 1 }));

      expect((await commitmentRepo.findById(commitment.id))?.status).toBe('confirmed');
    });

    it('records a QR paid for less than its amount without advancing the commitment', async () => {
      const commitment = await newCommitment();
      const charge = await chargeRepo.create({
        commitmentId: commitment.id,
        method: 'codi_qr',
        amountCents: 15000,
        chargedAmountCents: 15000,
        concept: 'Anticipo Acrilicas',
        peyChargeId: 'qr-short',
        status: 'pending',
        expiresAt: null,
      });

      await service.handleWebhook('wh-qr-short', {
        type: 'codi.qr.payment_received',
        transactionId: 'txn-qr-short',
        amountCents: 100,
        datePaid: new Date('2026-12-05T04:29:02Z'),
        concept: 'Anticipo Acrilicas',
        codiQrId: 'qr-short',
        payload: { type: 'codi.qr.payment_received' },
      });

      expect((await chargeRepo.findById(charge.id))?.status).toBe('pending');
      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({
        paidAmountCents: 0,
        status: 'awaiting_deposit',
      });
    });
  });

  describe('payments that cover the total', () => {
    it('settles the commitment when the deposit equals the total', async () => {
      const commitment = await newCommitment({ depositAmountCents: 45000 });
      await newPushCharge(commitment.id, 'txn-full', { amountCents: 45000 });

      await service.handleWebhook('wh-full', pushEvent('txn-full'));

      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({
        status: 'settled',
        paidAmountCents: 45000,
      });
      expect(notifyOwner).toHaveBeenCalledWith(
        '✅ Ana Gómez pagó $450. Saldo liquidado de jue 10 dic, 5:00 pm. Folio 12345678901234567890.'
      );
      expect(notifyClient).toHaveBeenCalledTimes(1);
      expect(notifyClient.mock.calls[0][0]).toMatchObject({ kind: 'balance', amountCents: 45000 });
    });

    it('drops the settled commitment from the open ones', async () => {
      const commitmentsService = new CommitmentsService({
        commitmentRepository: commitmentRepo,
        chargeDraftRepository: new DrizzleChargeDraftRepository(dbClient),
        chargeRepository: chargeRepo,
      });
      const commitment = await newCommitment({ depositAmountCents: 45000 });
      await newPushCharge(commitment.id, 'txn-full', { amountCents: 45000 });
      expect(await commitmentsService.findOpenByClientName(businessId, 'Ana')).toMatchObject({
        kind: 'found',
      });

      await service.handleWebhook('wh-full', pushEvent('txn-full'));

      expect(await commitmentsService.findOpenByClientName(businessId, 'Ana')).toEqual({
        kind: 'none',
      });
    });

    it('settles a confirmed commitment once its payments add up to the total', async () => {
      const commitment = await newCommitment({ status: 'confirmed', paidAmountCents: 15000 });
      await newPushCharge(commitment.id, 'txn-rest', { amountCents: 30000 });

      await service.handleWebhook('wh-rest', pushEvent('txn-rest'));

      expect((await commitmentRepo.findById(commitment.id))?.status).toBe('settled');
      expect(notifyClient.mock.calls.map(([input]) => input.kind)).toEqual(['balance']);
    });

    it('settles on an overpayment', async () => {
      const commitment = await newCommitment({ status: 'completed', paidAmountCents: 20000 });
      await newPushCharge(commitment.id, 'txn-over', { amountCents: 30000 });

      await service.handleWebhook('wh-over', pushEvent('txn-over'));

      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({
        status: 'settled',
        paidAmountCents: 50000,
      });
      expect(notifyClient.mock.calls.map(([input]) => input.kind)).toEqual(['balance']);
    });

    it('does not notify the client again when money arrives after settling', async () => {
      const commitment = await newCommitment({ status: 'settled', paidAmountCents: 45000 });
      await newPushCharge(commitment.id, 'txn-late');

      await service.handleWebhook('wh-late', pushEvent('txn-late'));

      expect((await commitmentRepo.findById(commitment.id))?.status).toBe('settled');
      expect(notifyClient).not.toHaveBeenCalled();
    });

    it('keeps a cancelled commitment cancelled even when the total is paid', async () => {
      const commitment = await newCommitment({ status: 'cancelled', depositAmountCents: 45000 });
      await newPushCharge(commitment.id, 'txn-cancelled', { amountCents: 45000 });

      await service.handleWebhook('wh-cancelled', pushEvent('txn-cancelled'));

      expect((await commitmentRepo.findById(commitment.id))?.status).toBe('cancelled');
      expect(notifyClient).not.toHaveBeenCalled();
    });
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

  describe('client payment confirmations', () => {
    it('confirms a deposit to the client with the business amount, not the settled cent', async () => {
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      const result = await service.handleWebhook('wh-1', pushEvent('txn-1', { amountCents: 1 }));

      expect(notifyClient).toHaveBeenCalledTimes(1);
      expect(notifyClient.mock.calls[0][0]).toMatchObject({
        kind: 'deposit',
        amountCents: 15000,
        commitment: { id: commitment.id, clientName: 'Ana Gómez', clientPhone: CLIENT_PHONE },
      });
      expect(result).toMatchObject({
        status: 'recorded',
        clientConfirmation: { kind: 'deposit', amountCents: 15000 },
      });
    });

    it('sends the client the real deposit text through the notifier', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {});
      const sendText = vi.fn(async () => ({ messageId: 'wamid.client' }));
      service = buildService({ notifyClient: createClientNotifier({ sendText }).notify });
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      await service.handleWebhook('wh-1', pushEvent('txn-1', { amountCents: 1 }));

      expect(sendText).toHaveBeenCalledWith(
        '526691234567',
        'Hola Ana Gómez: recibimos tu anticipo de $150. Tu cita de Acrílicas quedó apartada para jue 10 dic, 5:00 pm. Te esperamos.'
      );
      vi.restoreAllMocks();
    });

    it('confirms a settled balance to the client', async () => {
      const commitment = await newCommitment({ status: 'completed', paidAmountCents: 15000 });
      await newPushCharge(commitment.id, 'txn-balance', {
        amountCents: 30000,
        concept: 'Saldo Acrilicas',
      });

      await service.handleWebhook('wh-balance', pushEvent('txn-balance'));

      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({ status: 'settled' });
      expect(notifyClient).toHaveBeenCalledTimes(1);
      expect(notifyClient.mock.calls[0][0]).toMatchObject({ kind: 'balance', amountCents: 30000 });
    });

    it('notifies the client once when the same webhook is delivered twice', async () => {
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      await service.handleWebhook('wh-1', pushEvent('txn-1'));
      await service.handleWebhook('wh-1', pushEvent('txn-1'));
      await service.handleWebhook('wh-2', pushEvent('txn-1'));

      expect(notifyClient).toHaveBeenCalledTimes(1);
    });

    it('notifies the client once when polling records first and the webhook arrives later', async () => {
      const commitment = await newCommitment();
      const push = await pey.createPushCharge({
        amountCents: 1,
        phoneNumber: CLIENT_PHONE,
        concept: 'Anticipo Acrilicas',
      });
      await newPushCharge(commitment.id, push.transactionId);
      pey.pay(push.transactionId, new Date('2026-12-05T04:29:02Z'));

      await service.refreshPendingPayments();
      await service.handleWebhook('wh-late', pushEvent(push.transactionId));

      expect(notifyClient).toHaveBeenCalledTimes(1);
    });

    it('does not notify the client when a payment leaves an already-confirmed commitment unchanged', async () => {
      const commitment = await newCommitment({ status: 'confirmed', paidAmountCents: 15000 });
      await newPushCharge(commitment.id, 'txn-extra', { amountCents: 5000 });

      const result = await service.handleWebhook('wh-extra', pushEvent('txn-extra'));

      expect(result).toMatchObject({ status: 'recorded', clientConfirmation: null });
      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({
        status: 'confirmed',
        paidAmountCents: 20000,
      });
      expect(notifyOwner).toHaveBeenCalledTimes(1);
      expect(notifyClient).not.toHaveBeenCalled();
    });

    it('does not notify the client when a payment does not reach the deposit', async () => {
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-short', { amountCents: 5000 });

      await service.handleWebhook('wh-short', pushEvent('txn-short'));

      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({ status: 'awaiting_deposit' });
      expect(notifyClient).not.toHaveBeenCalled();
    });

    it('never notifies a client for a demo QR payment', async () => {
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

      const result = await service.handleWebhook('wh-qr-1', {
        type: 'codi.qr.payment_received',
        transactionId: 'txn-qr-1',
        amountCents: 1,
        datePaid: new Date('2026-12-05T04:29:02Z'),
        concept: 'Demo Relay',
        codiQrId: 'qr-1',
        payload: { type: 'codi.qr.payment_received' },
      });

      expect(result).toMatchObject({ status: 'recorded', clientConfirmation: null });
      expect(notifyClient).not.toHaveBeenCalled();
    });

    it('works without a client notifier configured', async () => {
      service = buildService({ notifyClient: undefined });
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      const result = await service.handleWebhook('wh-1', pushEvent('txn-1'));

      expect(result).toMatchObject({ status: 'recorded' });
      expect(notifyOwner).toHaveBeenCalledTimes(1);
    });
  });

  describe('client confirmation ordering and failures', () => {
    it('sends the owner message before the client message', async () => {
      const calls: string[] = [];
      notifyOwner.mockImplementation(async () => {
        calls.push('owner');
      });
      notifyClient.mockImplementation(async () => {
        calls.push('client');
        return { status: 'sent', messageId: null };
      });
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      await service.handleWebhook('wh-1', pushEvent('txn-1'));

      expect(calls).toEqual(['owner', 'client']);
    });

    it('still confirms to the client when the owner send fails', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {});
      notifyOwner.mockRejectedValueOnce(new Error('owner down'));
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      await service.handleWebhook('wh-1', pushEvent('txn-1'));

      expect(notifyClient).toHaveBeenCalledTimes(1);
      vi.restoreAllMocks();
    });

    it('logs only status and code when the owner send fails, never the provider message', async () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      notifyOwner.mockRejectedValueOnce(
        new KapsoError('Re-engagement message to 525550109876: window closed', 400, 131047)
      );
      const commitment = await newCommitment();
      const charge = await newPushCharge(commitment.id, 'txn-1');

      await service.handleWebhook('wh-1', pushEvent('txn-1'));

      const entries = log.mock.calls.map(
        ([line]) => JSON.parse(String(line)) as Record<string, unknown>
      );
      expect(entries.filter((entry) => entry.event === 'payments.notify.failed')).toEqual([
        {
          event: 'payments.notify.failed',
          chargeId: charge.id,
          error: 'send_failed',
          httpStatus: 400,
          code: 131047,
        },
      ]);
      vi.restoreAllMocks();
    });

    it('keeps the payment, charge and commitment when the client send fails, and warns the owner separately', async () => {
      notifyClient.mockResolvedValueOnce({ status: 'failed', error: 'send_failed', httpStatus: 400, code: 131047 });
      const commitment = await newCommitment();
      const charge = await newPushCharge(commitment.id, 'txn-1');

      const result = await service.handleWebhook('wh-1', pushEvent('txn-1'));

      expect(result).toMatchObject({ status: 'recorded' });
      expect(await paymentRepo.findByChargeId(charge.id)).toHaveLength(1);
      expect((await chargeRepo.findById(charge.id))?.status).toBe('paid');
      expect(await commitmentRepo.findById(commitment.id)).toMatchObject({
        status: 'confirmed',
        paidAmountCents: 15000,
      });
      expect(notifyOwner.mock.calls.map(([text]) => text)).toEqual([
        '✅ Ana Gómez pagó $150. Lugar apartado para jue 10 dic, 5:00 pm. Folio 12345678901234567890.',
        'No pude avisarle a Ana Gómez por WhatsApp.',
      ]);
    });

    it('warns the owner about an invalid client phone', async () => {
      notifyClient.mockResolvedValueOnce({ status: 'failed', error: 'invalid_phone' });
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      await service.handleWebhook('wh-1', pushEvent('txn-1'));

      expect(notifyOwner).toHaveBeenLastCalledWith(
        'No tengo un teléfono válido de Ana Gómez, no pude avisarle.'
      );
    });

    it('treats a throwing client notifier as a failure without breaking the payment', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {});
      notifyClient.mockRejectedValueOnce(new Error('unexpected'));
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      const result = await service.handleWebhook('wh-1', pushEvent('txn-1'));

      expect(result).toMatchObject({ status: 'recorded' });
      expect(notifyOwner).toHaveBeenLastCalledWith('No pude avisarle a Ana Gómez por WhatsApp.');
      vi.restoreAllMocks();
    });

    it('logs only status and code for a failed client send, never the raw provider body', async () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      const sendText = vi.fn(async () => {
        throw new KapsoError(
          '(#131047) Re-engagement message to 526691234567: more than 24 hours have passed',
          400,
          131047
        );
      });
      service = buildService({ notifyClient: createClientNotifier({ sendText }).notify });
      const commitment = await newCommitment();
      await newPushCharge(commitment.id, 'txn-1');

      await service.handleWebhook('wh-1', pushEvent('txn-1'));

      const lines = log.mock.calls.map(([line]) => String(line));
      const failed = lines
        .map((line) => JSON.parse(line) as Record<string, unknown>)
        .find((entry) => entry.event === 'client.notify.failed');

      expect(failed).toMatchObject({
        kind: 'deposit',
        commitmentId: commitment.id,
        error: 'send_failed',
        httpStatus: 400,
        code: 131047,
      });
      const output = lines.join('\n');
      expect(output).not.toContain('6691234567');
      expect(output).not.toContain('Re-engagement');
      expect(output).not.toContain('anticipo de');
      vi.restoreAllMocks();
    });
  });
});
