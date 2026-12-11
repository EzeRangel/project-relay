import { describe, it, expect, vi, afterEach } from 'vitest';
import type { KapsoClientConfig } from '../kapso/client';
import { CLIENT_NOTIFY_TIMEOUT_MS, createKapsoClientNotifier } from './kapsoClientNotifier';

const commitment = {
  id: 42,
  clientName: 'Ana Gómez',
  clientPhone: '6692727289',
  service: 'Acrílicas',
  scheduledAt: new Date(Date.UTC(2026, 11, 10, 17, 0)),
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createKapsoClientNotifier', () => {
  it.each([
    ['no Kapso configuration', {}],
    ['no API key', { KAPSO_PHONE_NUMBER_ID: '597907523413541' }],
    ['no phone number id', { KAPSO_API_KEY: 'kapso-key' }],
  ])('returns null with %s, so services are built without it', (_label, env) => {
    const makeClient = vi.fn();

    expect(createKapsoClientNotifier(env, makeClient)).toBeNull();
    expect(makeClient).not.toHaveBeenCalled();
  });

  it('builds a dedicated Kapso client with a five-second timeout', () => {
    const makeClient = vi.fn((config: KapsoClientConfig) => ({
      config,
      sendText: vi.fn(async () => ({ messageId: 'wamid.client' })),
    }));

    const notifier = createKapsoClientNotifier(
      { KAPSO_API_KEY: 'kapso-key', KAPSO_PHONE_NUMBER_ID: '597907523413541' },
      makeClient
    );

    expect(notifier).not.toBeNull();
    expect(CLIENT_NOTIFY_TIMEOUT_MS).toBe(5_000);
    expect(makeClient).toHaveBeenCalledWith({
      apiKey: 'kapso-key',
      phoneNumberId: '597907523413541',
      timeoutMs: 5_000,
    });
  });

  it('sends through the client it built', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const sendText = vi.fn<(to: string, body: string) => Promise<{ messageId: string }>>(
      async () => ({ messageId: 'wamid.client' })
    );

    const notifier = createKapsoClientNotifier(
      { KAPSO_API_KEY: 'kapso-key', KAPSO_PHONE_NUMBER_ID: '597907523413541' },
      () => ({ sendText })
    );

    await expect(notifier!.notify({ kind: 'appointment', commitment })).resolves.toEqual({
      status: 'sent',
      messageId: 'wamid.client',
    });
    expect(sendText.mock.calls[0][0]).toBe('526692727289');
  });
});
