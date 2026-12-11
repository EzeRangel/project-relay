import { describe, it, expect, vi, afterEach } from 'vitest';
import { KapsoError } from '../kapso/client';
import { phoneTag } from '../log';
import {
  buildClientConfirmation,
  createClientNotifier,
  ownerWarning,
  type ClientConfirmation,
} from './clientNotifier';

const commitment = {
  id: 42,
  clientName: 'Ana Gómez',
  clientPhone: '6692727289',
  service: 'Acrílicas',
  scheduledAt: new Date(Date.UTC(2026, 11, 10, 17, 0)),
};

const deposit: ClientConfirmation = { kind: 'deposit', commitment, amountCents: 15000 };

function messenger(impl: (to: string, body: string) => Promise<unknown>) {
  return { sendText: vi.fn(impl) };
}

function loggedEvents(spy: { mock: { calls: unknown[][] } }) {
  return spy.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildClientConfirmation', () => {
  it('confirms an appointment held without a deposit', () => {
    expect(buildClientConfirmation({ kind: 'appointment', commitment })).toBe(
      'Hola Ana Gómez: tu cita de Acrílicas quedó apartada para jue 10 dic, 5:00 pm. Te esperamos.'
    );
  });

  it('confirms a received deposit with the business amount', () => {
    expect(buildClientConfirmation(deposit)).toBe(
      'Hola Ana Gómez: recibimos tu anticipo de $150. Tu cita de Acrílicas quedó apartada para jue 10 dic, 5:00 pm. Te esperamos.'
    );
  });

  it('confirms a settled balance', () => {
    expect(buildClientConfirmation({ kind: 'balance', commitment, amountCents: 30000 })).toBe(
      'Hola Ana Gómez: recibimos tu pago de $300. Tu cita de Acrílicas del jue 10 dic, 5:00 pm quedó liquidada. Gracias.'
    );
  });

  it('uses no emoji and no markdown', () => {
    for (const input of [
      { kind: 'appointment', commitment } as const,
      deposit,
      { kind: 'balance', commitment, amountCents: 30000 } as const,
    ]) {
      const text = buildClientConfirmation(input);
      expect(text).not.toMatch(/[*_~`]/);
      expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(text).not.toContain('\n');
    }
  });
});

describe('ownerWarning', () => {
  it('names the client when the send failed', () => {
    expect(ownerWarning('Ana Gómez', { status: 'failed', error: 'send_failed' })).toBe(
      'No pude avisarle a Ana Gómez por WhatsApp.'
    );
  });

  it('explains an invalid destination', () => {
    expect(ownerWarning('Ana Gómez', { status: 'failed', error: 'invalid_phone' })).toBe(
      'No tengo un teléfono válido de Ana Gómez, no pude avisarle.'
    );
  });
});

describe('ClientNotifier', () => {
  it('sends the confirmation to 52 + the stored ten digits', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const send = messenger(async () => ({ messageId: 'wamid.client' }));

    const result = await createClientNotifier(send).notify(deposit);

    expect(result).toEqual({ status: 'sent', messageId: 'wamid.client' });
    expect(send.sendText).toHaveBeenCalledWith('526692727289', buildClientConfirmation(deposit));
    expect(loggedEvents(log)).toEqual([
      {
        event: 'client.notify.sent',
        kind: 'deposit',
        commitmentId: 42,
        phoneTag: phoneTag('526692727289'),
      },
    ]);
  });

  it('normalizes a legacy 521 phone before sending', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const send = messenger(async () => ({ messageId: null }));

    const result = await createClientNotifier(send).notify({
      ...deposit,
      commitment: { ...commitment, clientPhone: '5216692727289' },
    });

    expect(result).toEqual({ status: 'sent', messageId: null });
    expect(send.sendText.mock.calls[0][0]).toBe('526692727289');
  });

  it('fails without calling Kapso when the phone is invalid', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const send = messenger(async () => ({ messageId: 'never' }));

    const result = await createClientNotifier(send).notify({
      ...deposit,
      commitment: { ...commitment, clientPhone: '669272728' },
    });

    expect(result).toEqual({ status: 'failed', error: 'invalid_phone' });
    expect(send.sendText).not.toHaveBeenCalled();
    expect(loggedEvents(log)).toEqual([
      {
        event: 'client.notify.failed',
        kind: 'deposit',
        commitmentId: 42,
        phoneTag: phoneTag('669272728'),
        error: 'invalid_phone',
      },
    ]);
  });

  it('returns a failure carrying only the status and code when Kapso rejects', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const send = messenger(async () => {
      throw new KapsoError('Re-engagement message to 526692727289: window closed', 400, 131047);
    });

    const result = await createClientNotifier(send).notify(deposit);

    expect(result).toEqual({ status: 'failed', error: 'send_failed', httpStatus: 400, code: 131047 });
    expect(loggedEvents(log)).toEqual([
      {
        event: 'client.notify.failed',
        kind: 'deposit',
        commitmentId: 42,
        phoneTag: phoneTag('526692727289'),
        error: 'send_failed',
        httpStatus: 400,
        code: 131047,
      },
    ]);
  });

  it('never logs the phone, the message body or the provider body', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const send = messenger(async () => {
      throw new KapsoError('Recipient 526692727289 not in sandbox session', 400);
    });

    await createClientNotifier(send).notify(deposit);

    const output = log.mock.calls.map(([line]) => String(line)).join('\n');
    expect(output).not.toContain('6692727289');
    expect(output).not.toContain('sandbox session');
    expect(output).not.toContain('anticipo');
  });

  it('reports a timeout without throwing', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const send = messenger(async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    });

    await expect(createClientNotifier(send).notify(deposit)).resolves.toEqual({
      status: 'failed',
      error: 'timeout',
    });
  });

  it('treats an odd payload from the messenger as sent without an id', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});

    for (const payload of [undefined, null, 'ok', { messageId: 7 }, {}]) {
      const send = messenger(async () => payload);
      await expect(createClientNotifier(send).notify(deposit)).resolves.toEqual({
        status: 'sent',
        messageId: null,
      });
    }
  });

  it('never throws, whatever the messenger rejects with', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const rejections: unknown[] = ['boom', null, undefined, 42, { odd: true }, new TypeError('fetch failed')];

    for (const reason of rejections) {
      const send = messenger(() => Promise.reject(reason));
      await expect(createClientNotifier(send).notify(deposit)).resolves.toEqual({
        status: 'failed',
        error: 'send_failed',
      });
    }
  });

  it('never throws when the messenger throws synchronously', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const send = {
      sendText: () => {
        throw new Error('sync failure');
      },
    };

    await expect(createClientNotifier(send).notify(deposit)).resolves.toEqual({
      status: 'failed',
      error: 'send_failed',
    });
  });
});
