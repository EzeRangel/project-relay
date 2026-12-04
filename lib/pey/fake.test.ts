import { describe, it, expect } from 'vitest';
import { FakePeyClient } from './fake';
import { HttpPeyClient, PeyError } from './client';
import { createPeyClient } from './index';

describe('FakePeyClient', () => {
  it('creates push charges that stay pending until paid', async () => {
    const pey = new FakePeyClient();

    const push = await pey.createPushCharge({
      amountCents: 1,
      phoneNumber: '6691234567',
      concept: 'Anticipo',
    });

    expect(push.codiId).toMatch(/^\d{20}$/);
    expect((await pey.getTransaction(push.transactionId)).status).toBe('PENDING');

    const paidAt = new Date('2026-12-10T17:00:00Z');
    pey.pay(push.transactionId, paidAt);

    expect(await pey.getTransaction(push.transactionId)).toMatchObject({
      status: 'PAID',
      amountCents: 1,
      payableType: 'API_CODI_PN',
      payableId: push.codiId,
      datePaid: paidAt,
    });
  });

  it('records every call so rehearsals can assert what would have been sent', async () => {
    const pey = new FakePeyClient();

    await pey.createQr({ amountCents: 1, concept: 'Demo', expirationSeconds: 0 });
    await pey.createPaymentLink({
      amountCents: 100,
      successUrl: 'https://example.com/ok',
      backUrl: 'https://example.com/back',
    });

    expect(pey.calls.map((call) => call.method)).toEqual(['createQr', 'createPaymentLink']);
  });

  it('rejects the same invalid input the real client rejects', async () => {
    const pey = new FakePeyClient();

    await expect(
      pey.createPushCharge({ amountCents: 0, phoneNumber: '6691234567', concept: 'x' })
    ).rejects.toThrow(PeyError);
    await expect(
      pey.createPushCharge({ amountCents: 1, phoneNumber: '123', concept: 'x' })
    ).rejects.toThrow(PeyError);
  });

  it('answers 404 for an unknown transaction', async () => {
    await expect(new FakePeyClient().getTransaction('nope')).rejects.toMatchObject({
      status: 404,
      type: 'NOT_FOUND',
    });
  });

  it('can be told to fail the next push, to rehearse the fallback path', async () => {
    const pey = new FakePeyClient();
    pey.failNextPush(new PeyError('Payer has no CoDi', { status: 400, type: 'INVALID_STATE' }));

    await expect(
      pey.createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' })
    ).rejects.toMatchObject({ type: 'INVALID_STATE' });
    await expect(
      pey.createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' })
    ).resolves.toBeTruthy();
  });
});

describe('createPeyClient', () => {
  it('returns the shared fake when REHEARSAL=1', () => {
    const first = createPeyClient({ REHEARSAL: '1' });
    const second = createPeyClient({ REHEARSAL: '1' });

    expect(first).toBeInstanceOf(FakePeyClient);
    expect(second).toBe(first);
  });

  it('returns the HTTP client otherwise', () => {
    expect(createPeyClient({ REHEARSAL: '0', PEY_API_KEY: 'k' })).toBeInstanceOf(HttpPeyClient);
    expect(createPeyClient({ PEY_API_KEY: 'k' })).toBeInstanceOf(HttpPeyClient);
  });
});
