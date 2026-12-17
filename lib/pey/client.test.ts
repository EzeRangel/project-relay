import { describe, it, expect, vi, afterEach } from 'vitest';
import { HttpPeyClient, PeyError, centsToPesos } from './client';

const config = {
  apiKey: 'pey-key',
  baseUrl: 'https://api.pey.mx',
  // Tests never wait for real backoff.
  sleep: () => Promise.resolve(),
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function mockFetch(...responses: Response[]) {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockResolvedValueOnce(response);
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function peyError(type: string, message: string, requestId = 'req-123') {
  return { error: { type, message, requestId } };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('centsToPesos', () => {
  it('converts integer cents to the MXN decimal Pey expects', () => {
    expect(centsToPesos(1)).toBe(0.01);
    expect(centsToPesos(15000)).toBe(150);
    expect(centsToPesos(45050)).toBe(450.5);
  });

  it('rejects amounts that are not positive whole cents', () => {
    expect(() => centsToPesos(0)).toThrow(RangeError);
    expect(() => centsToPesos(-5)).toThrow(RangeError);
    expect(() => centsToPesos(1.5)).toThrow(RangeError);
  });
});

describe('HttpPeyClient.createPushCharge', () => {
  it('posts the push with Bearer auth and the amount in pesos', async () => {
    const fetchMock = mockFetch(
      json({ transactionId: '01JTXN', codiId: '12345678901234567890' })
    );

    const client = new HttpPeyClient(config);
    const result = await client.createPushCharge({
      amountCents: 1,
      phoneNumber: '6691234567',
      concept: 'Anticipo acrílicas',
      expirationSeconds: 360,
    });

    expect(result).toEqual({ transactionId: '01JTXN', codiId: '12345678901234567890' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.pey.mx/codi/pn');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer pey-key');
    expect(JSON.parse(init.body)).toEqual({
      amount: 0.01,
      phoneNumber: '6691234567',
      concept: 'Anticipo acrílicas',
      expiration: 360,
    });
  });

  it('sends bankAccountId only when it is configured', async () => {
    const fetchMock = mockFetch(json({ transactionId: 't', codiId: 'c' }));

    const client = new HttpPeyClient({ ...config, bankAccountId: '01JBANK' });
    await client.createPushCharge({
      amountCents: 100,
      phoneNumber: '6691234567',
      concept: 'Saldo',
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body).bankAccountId).toBe('01JBANK');
  });

  it('refuses a phone that is not ten digits without calling Pey', async () => {
    const fetchMock = mockFetch();

    const client = new HttpPeyClient(config);

    await expect(
      client.createPushCharge({ amountCents: 1, phoneNumber: '526691234567', concept: 'x' })
    ).rejects.toThrow(PeyError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an expiration below the 360-second minimum', async () => {
    const fetchMock = mockFetch();

    const client = new HttpPeyClient(config);

    await expect(
      client.createPushCharge({
        amountCents: 1,
        phoneNumber: '6691234567',
        concept: 'x',
        expirationSeconds: 60,
      })
    ).rejects.toThrow(PeyError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('truncates the concept to the 40 characters CoDi shows', async () => {
    const fetchMock = mockFetch(json({ transactionId: 't', codiId: 'c' }));

    const client = new HttpPeyClient(config);
    await client.createPushCharge({
      amountCents: 1,
      phoneNumber: '6691234567',
      concept: 'A'.repeat(60),
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body).concept).toHaveLength(40);
  });

  it('surfaces the Pey error type and requestId', async () => {
    mockFetch(json(peyError('INVALID_STATE', 'API key does not have CoDi enabled'), 400));

    const client = new HttpPeyClient(config);
    const error = await client
      .createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PeyError);
    expect(error).toMatchObject({
      status: 400,
      type: 'INVALID_STATE',
      requestId: 'req-123',
      message: 'API key does not have CoDi enabled',
    });
  });

  it('throws when the success body does not match the contract', async () => {
    mockFetch(json({ unexpected: true }));

    const client = new HttpPeyClient(config);

    await expect(
      client.createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' })
    ).rejects.toMatchObject({ type: 'INVALID_RESPONSE' });
  });
});

describe('HttpPeyClient retries', () => {
  it('backs off and retries on 429', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const fetchMock = mockFetch(
      json(peyError('CALL_LIMIT_REACHED', 'Slow down'), 429),
      json({ transactionId: 't', codiId: 'c' })
    );

    const client = new HttpPeyClient({ ...config, sleep });
    const result = await client.createPushCharge({
      amountCents: 1,
      phoneNumber: '6691234567',
      concept: 'x',
    });

    expect(result.transactionId).toBe('t');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('honours Retry-After when Pey sends it', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    mockFetch(
      json(peyError('CALL_LIMIT_REACHED', 'Slow down'), 429, { 'retry-after': '2' }),
      json({ transactionId: 't', codiId: 'c' })
    );

    const client = new HttpPeyClient({ ...config, sleep });
    await client.createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' });

    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('caps a long Retry-After at five seconds', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const fetchMock = mockFetch(
      json(peyError('CALL_LIMIT_REACHED', 'Slow down'), 429, { 'retry-after': '3600' }),
      json({ transactionId: 't', codiId: 'c' })
    );

    const client = new HttpPeyClient({ ...config, sleep });
    await client.createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' });

    expect(sleep.mock.calls).toEqual([[5000]]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries on 503 and gives up after the retry budget', async () => {
    const fetchMock = mockFetch(
      json(peyError('SERVICE_UNAVAILABLE', 'Down'), 503),
      json(peyError('SERVICE_UNAVAILABLE', 'Down'), 503),
      json(peyError('SERVICE_UNAVAILABLE', 'Down'), 503)
    );

    const client = new HttpPeyClient({ ...config, maxRetries: 2 });

    await expect(client.getTransaction('01JTXN')).rejects.toMatchObject({
      status: 503,
      type: 'SERVICE_UNAVAILABLE',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('never retries a 400, which would repeat a rejected charge', async () => {
    const fetchMock = mockFetch(json(peyError('INVALID_AMOUNT', 'Bad amount'), 400));

    const client = new HttpPeyClient(config);

    await expect(
      client.createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' })
    ).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never retries a POST after a network failure, because Pey may have sent the push', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    vi.stubGlobal('fetch', fetchMock);

    const client = new HttpPeyClient(config);

    await expect(
      client.createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' })
    ).rejects.toMatchObject({ type: 'NETWORK_ERROR' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('HttpPeyClient logging', () => {
  it('logs the requestId and never the phone number or API key', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    mockFetch(json(peyError('INVALID_STATE', 'No CoDi', 'H4HLJjBZoAMEaOw='), 400));

    const client = new HttpPeyClient(config);
    await client
      .createPushCharge({ amountCents: 1, phoneNumber: '6691234567', concept: 'x' })
      .catch(() => {});

    const lines = log.mock.calls.map((call) => String(call[0])).join('\n');
    expect(lines).toContain('H4HLJjBZoAMEaOw=');
    expect(lines).toContain('/codi/pn');
    expect(lines).not.toContain('6691234567');
    expect(lines).not.toContain('pey-key');
  });
});

describe('HttpPeyClient.createQr', () => {
  it('creates a QR that never expires and returns the payload string', async () => {
    const fetchMock = mockFetch(
      json({ id: 'IDC123', qrString: '{"TYP":20}', qrImage: null }, 201)
    );

    const client = new HttpPeyClient(config);
    const result = await client.createQr({
      amountCents: 1,
      concept: 'Demo Relay',
      expirationSeconds: 0,
    });

    expect(result).toEqual({ id: 'IDC123', qrString: '{"TYP":20}', qrImage: null });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.pey.mx/codi/qr');
    expect(JSON.parse(init.body)).toEqual({
      amount: 0.01,
      concept: 'Demo Relay',
      expiration: 0,
      generateImage: false,
    });
  });

  it('refuses an expiration between 1 and 359 seconds', async () => {
    mockFetch();

    const client = new HttpPeyClient(config);

    await expect(
      client.createQr({ amountCents: 1, concept: 'x', expirationSeconds: 100 })
    ).rejects.toThrow(PeyError);
  });
});

describe('HttpPeyClient.createPaymentLink', () => {
  it('creates a link with HTTPS return URLs', async () => {
    const fetchMock = mockFetch(json({ id: '01JLINK', url: 'https://pay.pey.mx/l/abc' }));

    const client = new HttpPeyClient(config);
    const result = await client.createPaymentLink({
      amountCents: 15000,
      successUrl: 'https://project-relay-omega.vercel.app/demo',
      backUrl: 'https://project-relay-omega.vercel.app/demo',
    });

    expect(result).toEqual({ id: '01JLINK', url: 'https://pay.pey.mx/l/abc' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.pey.mx/payment-link/create');
    expect(JSON.parse(init.body)).toEqual({
      amount: 150,
      successUrl: 'https://project-relay-omega.vercel.app/demo',
      backUrl: 'https://project-relay-omega.vercel.app/demo',
    });
  });

  it('refuses plain HTTP return URLs', async () => {
    mockFetch();

    const client = new HttpPeyClient(config);

    await expect(
      client.createPaymentLink({
        amountCents: 1,
        successUrl: 'http://localhost:3000',
        backUrl: 'https://ok.example',
      })
    ).rejects.toThrow(PeyError);
  });
});

describe('HttpPeyClient.getTransaction', () => {
  it('maps a paid transaction to cents and a Date, dropping the payer metadata', async () => {
    const fetchMock = mockFetch(
      json({
        id: '01JTXN',
        status: 'PAID',
        amount: 0.01,
        currency: 'MXN',
        paymentMethod: 'CODI',
        payableType: 'API_CODI_PN',
        payableId: '12345678901234567890',
        dateCreated: 1764900000,
        datePaid: 1764900042,
        metadata: { clabe: '012180015826225713', trackingKey: 'X' },
      })
    );

    const client = new HttpPeyClient(config);
    const transaction = await client.getTransaction('01JTXN');

    expect(fetchMock.mock.calls[0][0]).toBe('https://api.pey.mx/transaction/01JTXN');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    expect(transaction).toEqual({
      id: '01JTXN',
      status: 'PAID',
      amountCents: 1,
      paymentMethod: 'CODI',
      payableType: 'API_CODI_PN',
      payableId: '12345678901234567890',
      datePaid: new Date(1764900042 * 1000),
    });
    expect(JSON.stringify(transaction)).not.toContain('012180015826225713');
  });

  it('returns a null datePaid while the transaction is pending', async () => {
    mockFetch(json({ id: '01JTXN', status: 'PENDING', amount: 0.01 }));

    const client = new HttpPeyClient(config);
    const transaction = await client.getTransaction('01JTXN');

    expect(transaction.status).toBe('PENDING');
    expect(transaction.datePaid).toBeNull();
  });

  it('encodes the transaction id in the path', async () => {
    const fetchMock = mockFetch(json({ id: 'a/b', status: 'PENDING', amount: 1 }));

    await new HttpPeyClient(config).getTransaction('a/b');

    expect(fetchMock.mock.calls[0][0]).toBe('https://api.pey.mx/transaction/a%2Fb');
  });
});

describe('HttpPeyClient configuration', () => {
  it('refuses to call Pey without an API key', async () => {
    const fetchMock = mockFetch();

    const client = new HttpPeyClient({ ...config, apiKey: '' });

    await expect(client.getTransaction('01JTXN')).rejects.toMatchObject({
      type: 'NOT_CONFIGURED',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
