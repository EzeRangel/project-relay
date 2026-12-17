import { describe, it, expect, vi, afterEach } from 'vitest';
import { KapsoClient, KapsoError } from './client';

const config = {
  apiKey: 'kapso-key',
  phoneNumberId: '100000000000001',
  baseUrl: 'https://api.kapso.ai/meta/whatsapp',
  apiVersion: 'v24.0',
};

function mockFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('KapsoClient', () => {
  it('posts a text message to the phone number endpoint', async () => {
    const fetchMock = mockFetch(
      new Response(JSON.stringify({ messages: [{ id: 'wamid.sent' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const client = new KapsoClient(config);
    const result = await client.sendText('+52 555 010 9876', 'Hola');

    expect(result).toEqual({ messageId: 'wamid.sent' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.kapso.ai/meta/whatsapp/v24.0/100000000000001/messages');
    expect(init.method).toBe('POST');
    expect(init.headers['X-API-Key']).toBe('kapso-key');
    expect(JSON.parse(init.body)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '525550109876',
      type: 'text',
      text: { body: 'Hola' },
    });
  });

  it('returns a null message id when Kapso omits it', async () => {
    mockFetch(new Response(JSON.stringify({}), { status: 200 }));

    const client = new KapsoClient(config);

    expect(await client.sendText('525550109876', 'Hola')).toEqual({ messageId: null });
  });

  it('throws a KapsoError carrying the status and the provider message', async () => {
    mockFetch(
      new Response(JSON.stringify({ error: { message: 'Recipient not in sandbox session' } }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      })
    );

    const client = new KapsoClient(config);

    await expect(client.sendText('525550109876', 'Hola')).rejects.toMatchObject({
      name: 'KapsoError',
      status: 400,
      message: 'Recipient not in sandbox session',
    });
  });

  it('exposes the WhatsApp error code when Kapso returns one', async () => {
    mockFetch(
      new Response(
        JSON.stringify({ error: { message: 'Re-engagement message', code: 131047 } }),
        { status: 400, headers: { 'content-type': 'application/json' } }
      )
    );

    const client = new KapsoClient(config);
    const error = await client.sendText('525550109876', 'Hola').catch((err) => err);

    expect(error).toBeInstanceOf(KapsoError);
    expect(error.status).toBe(400);
    expect(error.code).toBe(131047);
  });

  it('never puts a non-JSON error body in the message', async () => {
    mockFetch(new Response('could not deliver "Hola" to 525550109876', { status: 502 }));

    const client = new KapsoClient(config);

    const error = await client.sendText('525550109876', 'Hola').catch((err) => err);

    expect(error).toBeInstanceOf(KapsoError);
    expect(error.status).toBe(502);
    expect(error.message).toBe('Kapso request failed with status 502');
    expect(error.code).toBeNull();
  });

  it('never puts an unrecognized JSON error body in the message', async () => {
    mockFetch(
      new Response(JSON.stringify({ detail: 'failed', to: '525550109876', text: 'Hola' }), {
        status: 422,
      })
    );

    const client = new KapsoClient(config);

    const error = await client.sendText('525550109876', 'Hola').catch((err) => err);

    expect(error).toBeInstanceOf(KapsoError);
    expect(error.message).toBe('Kapso request failed with status 422');
  });

  it('names the error code when Kapso sends one without a message', async () => {
    mockFetch(
      new Response(JSON.stringify({ error: { code: 131047, to: '525550109876' } }), { status: 400 })
    );

    const client = new KapsoClient(config);

    await expect(client.sendText('525550109876', 'Hola')).rejects.toMatchObject({
      message: 'Kapso request failed with status 400 (code 131047)',
      code: 131047,
    });
  });

  it('refuses to send without a phone number id', async () => {
    const client = new KapsoClient({ ...config, phoneNumberId: '' });

    await expect(client.sendText('525550109876', 'Hola')).rejects.toThrow(/phone number id/i);
  });
});
