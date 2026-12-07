import { beforeEach, describe, expect, it, vi } from 'vitest';

const getDemoQr = vi.fn();

vi.mock('../../../../lib/demo/factory', () => ({
  getDemoService: async () => ({ getDemoQr }),
}));

const { GET } = await import('./route');

describe('GET /api/demo/qr', () => {
  beforeEach(() => {
    getDemoQr.mockReset();
  });

  it('returns the QR payload and image without exposing the charge id', async () => {
    getDemoQr.mockResolvedValue({
      chargeId: 42,
      amountCents: 1,
      concept: 'Demo Relay',
      qrString: '{"v":1}',
      qrImage: 'iVBORw0KGgo=',
    });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      amountCents: 1,
      concept: 'Demo Relay',
      qrString: '{"v":1}',
      qrImage: 'iVBORw0KGgo=',
    });
  });

  it('answers 503 when Pey or the database fails', async () => {
    getDemoQr.mockRejectedValue(new Error('Pey down'));

    const response = await GET();

    expect(response.status).toBe(503);
  });
});
