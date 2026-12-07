import { beforeEach, describe, expect, it, vi } from 'vitest';

const reset = vi.fn();

vi.mock('../../../../lib/demo/factory', () => ({
  getDemoService: async () => ({ reset }),
}));

const { POST } = await import('./route');

function request(authorization?: string) {
  return new Request('http://localhost:3000/api/demo/reset', {
    method: 'POST',
    headers: authorization ? { authorization } : {},
  });
}

describe('POST /api/demo/reset', () => {
  beforeEach(() => {
    reset.mockReset();
  });

  it('passes the bearer token to the service and returns what was cleared', async () => {
    reset.mockResolvedValue({ status: 'reset', commitments: 2, payments: 3, messages: 9 });

    const response = await POST(request('Bearer s3cret'));

    expect(reset).toHaveBeenCalledWith('s3cret');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'reset', commitments: 2, payments: 3, messages: 9 });
  });

  it('answers 401 without a valid token', async () => {
    reset.mockResolvedValue({ status: 'forbidden' });

    const response = await POST(request());

    expect(reset).toHaveBeenCalledWith(null);
    expect(response.status).toBe(401);
  });

  it('answers 503 when no reset token is configured', async () => {
    reset.mockResolvedValue({ status: 'disabled' });

    expect((await POST(request('Bearer anything'))).status).toBe(503);
  });
});
