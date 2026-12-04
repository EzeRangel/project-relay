import type { OwnerAgent } from '../WhatsAppService';

/**
 * Placeholder agent for the messaging phase.
 *
 * It proves the WhatsApp round trip before the real agent exists: the owner
 * sends a message and gets their own words back, so a broken sandbox session
 * or webhook is visible immediately. Phase 4 replaces this with the Gemini
 * agent and the deterministic command layer.
 */
export class EchoAgent implements OwnerAgent {
  async respond({ text }: { businessId: number; phone: string; text: string }): Promise<string> {
    return `Recibí: «${text}». El asistente todavía no está conectado.`;
  }
}
