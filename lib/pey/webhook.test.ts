import { describe, expect, it } from 'vitest';
import captured from '../../test/fixtures/pey/codi.pn.payment_received.json';
import { parsePeyWebhook } from './webhook';

describe('parsePeyWebhook', () => {
  it('parses the captured push payment', () => {
    const event = parsePeyWebhook(captured.body);

    expect(event).toMatchObject({
      type: 'codi.pn.payment_received',
      transactionId: '01M927AVHW6265ESHWFR3J7RZE',
      amountCents: 1,
      concept: 'Anticipo Acrilicas',
    });
    expect(event?.datePaid.toISOString()).toBe('2026-12-05T04:29:02.000Z');
    expect(event?.codiQrId).toBeUndefined();
  });

  it('keeps only allowlisted fields, never the payer CLABE or tracking key', () => {
    const event = parsePeyWebhook(captured.body);
    const payload = JSON.stringify(event?.payload);

    expect(payload).not.toContain('clabe');
    expect(payload).not.toContain('trackingKey');
    expect(payload).not.toContain('[redacted 18 chars]');
    expect(payload).not.toContain('[redacted 10 chars]');
    expect(event?.payload).toEqual({
      type: 'codi.pn.payment_received',
      transactionId: '01M927AVHW6265ESHWFR3J7RZE',
      amountCents: 1,
      datePaid: '2026-12-05T04:29:02.000Z',
      concept: 'Anticipo Acrilicas',
      numRef: '0',
      metadata: { description: 'Anticipo Acrilicas', numRef: '0' },
    });
  });

  it('parses a QR payment and keeps the QR id for correlation', () => {
    const event = parsePeyWebhook({
      amount: 0.01,
      codiQrId: '35a13c183a',
      concept: 'Demo Relay',
      datePaid: 1796444942,
      numRef: '0',
      transactionId: '01M927AVHW6265ESHWFR3J7RZF',
      type: 'codi.qr.payment_received',
    });

    expect(event).toMatchObject({
      type: 'codi.qr.payment_received',
      codiQrId: '35a13c183a',
      transactionId: '01M927AVHW6265ESHWFR3J7RZF',
      amountCents: 1,
    });
  });

  it('ignores an event type the project does not process', () => {
    expect(
      parsePeyWebhook({
        amount: 0.01,
        datePaid: 1796444942,
        transactionId: '01M927AVHW6265ESHWFR3J7RZG',
        type: 'payment_link.status_updated',
      })
    ).toBeNull();
  });

  it('ignores a payment event missing required fields', () => {
    expect(
      parsePeyWebhook({
        amount: 0.01,
        datePaid: 1796444942,
        type: 'codi.pn.payment_received',
      })
    ).toBeNull();
  });

  it('ignores a QR payment without a QR id', () => {
    expect(
      parsePeyWebhook({
        amount: 0.01,
        datePaid: 1796444942,
        transactionId: '01M927AVHW6265ESHWFR3J7RZI',
        type: 'codi.qr.payment_received',
      })
    ).toBeNull();
  });
});
