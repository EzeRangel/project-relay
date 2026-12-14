/**
 * Manual verification for Phase 3. Not part of the suite: it only runs when
 * VERIFY_PHASE3=1, and with REHEARSAL=0 it sends a real $0.01 CoDi push to
 * DEMO_OWNER_PHONE through ChargesService on an ephemeral Neon branch.
 */
import { describe, it, expect } from 'vitest';
import { neonTesting } from '../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { businesses } from '../db/schema';
import { DrizzleCommitmentRepository } from '../repositories/drizzle/DrizzleCommitmentRepository';
import { DrizzleChargeDraftRepository } from '../repositories/drizzle/DrizzleChargeDraftRepository';
import { drizzleChargesTransaction } from '../repositories/drizzle/drizzleChargesTransaction';
import { createPeyClient } from '../lib/pey';
import { toTenDigitPhone } from '../lib/phone';
import { ChargesService } from '../lib/charges/service';

const enabled = process.env.VERIFY_PHASE3 === '1';

describe.runIf(enabled)('Phase 3 manual verification', () => {
  neonTesting();

  it('drafts, confirms and executes a deposit charge', async () => {
    const owner = process.env.DEMO_OWNER_PHONE!;
    const db = drizzle({ client: new Pool({ connectionString: process.env.DATABASE_URL! }) });
    const commitments = new DrizzleCommitmentRepository(db);
    const drafts = new DrizzleChargeDraftRepository(db);
    const pey = createPeyClient();

    const [business] = await db.insert(businesses).values({ name: 'Verificación Fase 3' }).returning();
    const commitment = await commitments.create({
      businessId: business.id,
      clientName: 'Prueba Relay',
      clientPhone: toTenDigitPhone(owner) ?? owner,
      service: 'Verificación',
      scheduledAt: new Date(),
      totalAmountCents: 45000,
      depositAmountCents: 15000,
    });

    const service = new ChargesService({
      ownerPhone: owner,
      pey,
      commitmentRepository: commitments,
      chargeDraftRepository: drafts,
      transaction: drizzleChargesTransaction(db),
      expirationSeconds: Number(process.env.CODI_EXPIRATION_SECONDS || 360),
      demoAmountOverrideCents: Number(process.env.DEMO_AMOUNT_OVERRIDE_CENTS || 1),
    });

    const draft = await service.draftCharge({ commitmentId: commitment.id, kind: 'deposit' });
    await service.confirmDraft(draft.id, {
      id: 'wamid.verify',
      from: owner,
      text: 'SÍ',
      receivedAt: new Date(Date.now() + 1000),
    });
    const charge = await service.executeCharge(draft.id);

    console.log(JSON.stringify({
      rehearsal: process.env.REHEARSAL === '1',
      amountCents: charge.amountCents,
      chargedAmountCents: charge.chargedAmountCents,
      concept: charge.concept,
      peyTransactionId: charge.peyTransactionId,
      codiId: charge.peyChargeId,
      expiresAt: charge.expiresAt,
    }, null, 2));

    expect(charge.chargedAmountCents).toBe(1);
    expect((await commitments.findById(commitment.id))?.status).toBe('awaiting_deposit');

    const transaction = await pey.getTransaction(charge.peyTransactionId!);
    console.log('Pey transaction status:', transaction.status);
    expect(['PENDING', 'PAID']).toContain(transaction.status);
  });
});
