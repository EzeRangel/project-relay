import { describe, expect, it } from 'vitest';
import { EchoAgent } from './EchoAgent';

describe('EchoAgent', () => {
  it('echoes the owner text and says the assistant is not connected yet', async () => {
    const reply = await new EchoAgent().respond({
      businessId: 1,
      phone: '6674794283',
      text: 'Hola',
    });

    expect(reply).toBe('Recibí: «Hola». El asistente todavía no está conectado.');
  });
});
