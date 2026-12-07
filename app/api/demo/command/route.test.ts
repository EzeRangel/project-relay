import { beforeEach, describe, expect, it, vi } from 'vitest';

const runCommand = vi.fn();

vi.mock('../../../../lib/demo/factory', () => ({
  getDemoService: async () => ({ runCommand }),
}));

const { POST } = await import('./route');

let ip = 0;

function request(body: unknown, forwardedFor = `203.0.113.${++ip}`) {
  return new Request('http://localhost:3000/api/demo/command', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': forwardedFor },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/demo/command', () => {
  beforeEach(() => {
    runCommand.mockReset();
    runCommand.mockImplementation(async (command: string) => ({
      command,
      text: '¿Cómo voy esta semana?',
      reply: 'Semana del 7 al 13 dic',
    }));
  });

  it('runs a canonical command and returns the reply', async () => {
    const response = await POST(request({ command: 'summary' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ command: 'summary', reply: 'Semana del 7 al 13 dic' });
    expect(runCommand).toHaveBeenCalledWith('summary');
  });

  it('refuses free text, a confirmation or an unknown key', async () => {
    for (const body of [{ command: 'SÍ' }, { text: 'SÍ' }, { command: 'toString' }, 'not json']) {
      const response = await POST(request(body));
      expect(response.status).toBe(400);
    }

    expect(runCommand).not.toHaveBeenCalled();
  });

  it('limits each visitor to six commands a minute', async () => {
    const visitor = '198.51.100.7, 10.0.0.1';
    const statuses: number[] = [];

    for (let i = 0; i < 7; i += 1) {
      statuses.push((await POST(request({ command: 'summary' }, visitor))).status);
    }

    expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 429]);
    const limited = await POST(request({ command: 'summary' }, visitor));
    expect(limited.headers.get('retry-after')).toMatch(/^\d+$/);
  });

  it('answers 500 when the service fails', async () => {
    runCommand.mockRejectedValue(new Error('db down'));

    const response = await POST(request({ command: 'declare' }));

    expect(response.status).toBe(500);
  });
});
