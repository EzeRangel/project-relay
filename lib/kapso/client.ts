import { toWhatsAppRecipient } from '../phone';

export interface KapsoClientConfig {
  apiKey: string;
  /** The Kapso phone number id the message is sent from. */
  phoneNumberId: string;
  baseUrl?: string;
  apiVersion?: string;
  /** Milliseconds before the request is abandoned. */
  timeoutMs?: number;
}

export interface SendTextResult {
  /** WhatsApp message id, when Kapso returns one. */
  messageId: string | null;
}

export class KapsoError extends Error {
  readonly status: number;
  /** WhatsApp error code, such as `131047` for a closed 24-hour window. */
  readonly code: number | null;

  constructor(message: string, status: number, code: number | null = null) {
    super(message);
    this.name = 'KapsoError';
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_BASE_URL = 'https://api.kapso.ai/meta/whatsapp';
const DEFAULT_API_VERSION = 'v24.0';
const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Minimal Kapso client: only what the demo needs.
 *
 * The sandbox accepts text and interactive messages to any phone with an
 * active sandbox session (the owner and the test client). Templates are not
 * supported there, so `sendText` is the whole surface for v0.2.
 */
export class KapsoClient {
  private readonly apiKey: string;
  private readonly phoneNumberId: string;
  private readonly baseUrl: string;
  private readonly apiVersion: string;
  private readonly timeoutMs: number;

  constructor(config: KapsoClientConfig) {
    this.apiKey = config.apiKey;
    this.phoneNumberId = config.phoneNumberId;
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.apiVersion = config.apiVersion ?? DEFAULT_API_VERSION;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async sendText(to: string, body: string): Promise<SendTextResult> {
    if (!this.phoneNumberId) {
      throw new KapsoError('Kapso phone number id is not configured', 500);
    }

    if (!this.apiKey) {
      throw new KapsoError('Kapso API key is not configured', 500);
    }

    const url = `${this.baseUrl}/${this.apiVersion}/${this.phoneNumberId}/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'X-API-Key': this.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toWhatsAppRecipient(to),
        type: 'text',
        text: { body },
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    const raw = await response.text();

    if (!response.ok) {
      throw new KapsoError(
        extractError(raw, response.status),
        response.status,
        extractErrorCode(raw)
      );
    }

    return { messageId: extractMessageId(raw) };
  }
}

function extractMessageId(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as { messages?: Array<{ id?: unknown }> };
    const id = parsed.messages?.[0]?.id;
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}

function extractErrorCode(raw: string): number | null {
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: unknown } };
    const code = parsed.error?.code;
    return typeof code === 'number' && Number.isFinite(code) ? code : null;
  } catch {
    return null;
  }
}

function extractError(raw: string, status: number): string {
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: unknown } };
    const message = parsed.error?.message;

    if (typeof message === 'string' && message) {
      return message;
    }
  } catch {
    // Fall through to the raw body.
  }

  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, 300) : `Kapso request failed with status ${status}`;
}
