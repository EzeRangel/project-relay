import { beforeEach, describe, expect, it, vi } from 'vitest';

const getState = vi.fn();

vi.mock('../../../../lib/demo/factory', () => ({
  getDemoService: async () => ({ getState }),
}));

const { GET } = await import('./route');

describe('GET /api/demo/state', () => {
  beforeEach(() => {
    getState.mockReset();
  });

  it('returns the state uncached', async () => {
    getState.mockResolvedValue({ generatedAt: '2026-12-07T18:00:00.000Z', payments: [] });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ payments: [] });
  });

  it('answers 500 when the service fails', async () => {
    getState.mockRejectedValue(new Error('db down'));

    expect((await GET()).status).toBe(500);
  });
});
