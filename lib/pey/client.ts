import { z } from 'zod';
import { logEvent } from '../log';

/**
 * Pey CoDi client.
 *
 * Verified against `docs.pey.mx/openapi.json` (December 2026). Pey has no
 * sandbox: every call against `https://api.pey.mx` moves real money, which is
 * why amounts are validated here before any request leaves the process.
 *
 * Money crosses this boundary as integer cents and is converted to the MXN
 * decimal Pey expects only when the body is built.
 */

export type PeyMetadata = Record<string, string | number | boolean | null>;

export interface PushChargeInput {
  amountCents: number;
  /** Ten-digit payer phone registered in the CoDi directory. */
  phoneNumber: string;
  /** Shown to the payer in their bank app. Truncated to 40 characters. */
  concept: string;
  /** Seconds the payer has to approve. Pey's minimum and default is 360. */
  expirationSeconds?: number;
  metadata?: PeyMetadata;
}

export interface PushChargeResult {
  /** Pey transaction ULID: correlates the webhook and `getTransaction`. */
  transactionId: string;
  /** Banxico CoDi folio (20 digits). */
  codiId: string;
}

export interface QrInput {
  amountCents: number;
  concept: string;
  /** 0 = never expires (and payable many times); otherwise at least 360. */
  expirationSeconds: number;
  generateImage?: boolean;
  metadata?: PeyMetadata;
}

export interface QrResult {
  /** Banxico IDC of the QR. */
  id: string;
  /** The payload to encode into a QR image. */
  qrString: string;
  /** Base64 PNG, only when `generateImage` was requested. */
  qrImage: string | null;
}

export interface PaymentLinkInput {
  amountCents: number;
  successUrl: string;
  backUrl: string;
}

export interface PaymentLinkResult {
  id: string;
  url: string;
}

export type PeyTransactionStatus = 'PENDING' | 'PAID';

/**
 * A transaction as Relay needs it. The payer's `metadata` (which carries
 * their CLABE) is deliberately not part of this type, so it cannot leak into
 * the database or the logs by accident.
 */
export interface PeyTransaction {
  id: string;
  status: PeyTransactionStatus;
  amountCents: number;
  paymentMethod: 'CARD' | 'CODI' | null;
  payableType: 'PAYMENT_LINK' | 'API_CODI_QR' | 'API_CODI_PN' | null;
  payableId: string | null;
  /** Null until the transaction is paid. */
  datePaid: Date | null;
}

/** The surface the rest of Relay depends on; the rehearsal fake implements it too. */
export interface PeyClient {
  createPushCharge(input: PushChargeInput): Promise<PushChargeResult>;
  createQr(input: QrInput): Promise<QrResult>;
  createPaymentLink(input: PaymentLinkInput): Promise<PaymentLinkResult>;
  getTransaction(id: string): Promise<PeyTransaction>;
}

/**
 * A failed Pey call. `type` is Pey's error type when it sent one, or a local
 * type (`INVALID_PARAMETER`, `INVALID_RESPONSE`, `NETWORK_ERROR`,
 * `NOT_CONFIGURED`) when the failure happened on this side.
 */
export class PeyError extends Error {
  readonly status: number;
  readonly type: string;
  readonly requestId: string | null;

  constructor(message: string, options: { status: number; type: string; requestId?: string | null }) {
    super(message);
    this.name = 'PeyError';
    this.status = options.status;
    this.type = options.type;
    this.requestId = options.requestId ?? null;
  }
}

/** Converts integer cents to the MXN decimal Pey expects (`1` → `0.01`). */
export function centsToPesos(cents: number): number {
  if (!Number.isInteger(cents) || cents <= 0) {
    throw new RangeError(`Amount must be a positive whole number of cents, got ${cents}`);
  }

  return cents / 100;
}

/** Converts a Pey MXN decimal back to integer cents. */
export function pesosToCents(pesos: number): number {
  return Math.round(pesos * 100);
}

export const CONCEPT_MAX_LENGTH = 40;
export const MIN_EXPIRATION_SECONDS = 360;

const pushResponse = z.object({
  transactionId: z.string().min(1),
  codiId: z.string().min(1),
});

const qrResponse = z.object({
  id: z.string().min(1),
  qrString: z.string().min(1),
  qrImage: z.string().nullish(),
});

const linkResponse = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
});

const transactionResponse = z.object({
  id: z.string().min(1),
  status: z.enum(['PENDING', 'PAID']),
  amount: z.number(),
  paymentMethod: z.enum(['CARD', 'CODI']).nullish(),
  payableType: z.enum(['PAYMENT_LINK', 'API_CODI_QR', 'API_CODI_PN']).nullish(),
  payableId: z.string().nullish(),
  datePaid: z.number().int().nullish(),
});

const errorBody = z.object({
  error: z.object({
    message: z.string().optional(),
    type: z.string().optional(),
    requestId: z.string().optional(),
  }),
});

export interface HttpPeyClientConfig {
  apiKey: string;
  baseUrl?: string;
  /** Receiving account ULID; omit to use the account linked to the API key. */
  bankAccountId?: string;
  /** Retries after a 429 or 503. Defaults to 2. */
  maxRetries?: number;
  /** Milliseconds before a request is abandoned. Defaults to 15 s. */
  timeoutMs?: number;
  /** Injected so tests do not wait for real backoff. */
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_BASE_URL = 'https://api.pey.mx';
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_TIMEOUT_MS = 15_000;
const BASE_BACKOFF_MS = 500;
/** Longest wait between attempts: a webhook or the owner's reply is on hold meanwhile. */
const MAX_BACKOFF_MS = 5_000;

/** Statuses Pey uses to say "not processed, try again later". */
const RETRYABLE_STATUSES = new Set([429, 503]);

export class HttpPeyClient implements PeyClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly bankAccountId: string | undefined;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(config: HttpPeyClientConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.bankAccountId = config.bankAccountId || undefined;
    this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.sleep = config.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async createPushCharge(input: PushChargeInput): Promise<PushChargeResult> {
    const expiration = validatePushInput(input);

    return this.request('POST', '/codi/pn', pushResponse, {
      amount: toPesos(input.amountCents),
      phoneNumber: input.phoneNumber,
      concept: truncateConcept(input.concept),
      expiration,
      ...this.bankAccount(),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    });
  }

  async createQr(input: QrInput): Promise<QrResult> {
    const expiration = validateQrInput(input);

    const result = await this.request('POST', '/codi/qr', qrResponse, {
      amount: toPesos(input.amountCents),
      concept: truncateConcept(input.concept),
      expiration,
      generateImage: input.generateImage ?? false,
      ...this.bankAccount(),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    });

    return { id: result.id, qrString: result.qrString, qrImage: result.qrImage ?? null };
  }

  async createPaymentLink(input: PaymentLinkInput): Promise<PaymentLinkResult> {
    validatePaymentLinkInput(input);

    return this.request('POST', '/payment-link/create', linkResponse, {
      amount: toPesos(input.amountCents),
      successUrl: input.successUrl,
      backUrl: input.backUrl,
    });
  }

  async getTransaction(id: string): Promise<PeyTransaction> {
    const result = await this.request(
      'GET',
      `/transaction/${encodeURIComponent(id)}`,
      transactionResponse
    );

    return {
      id: result.id,
      status: result.status,
      amountCents: pesosToCents(result.amount),
      paymentMethod: result.paymentMethod ?? null,
      payableType: result.payableType ?? null,
      payableId: result.payableId ?? null,
      datePaid: result.datePaid ? new Date(result.datePaid * 1000) : null,
    };
  }

  private bankAccount(): { bankAccountId?: string } {
    return this.bankAccountId ? { bankAccountId: this.bankAccountId } : {};
  }

  /**
   * Sends one request, retrying only when Pey says it did not process it
   * (429, 503). Network failures are never retried for POSTs: the push may
   * already have reached the payer, and a second one would double-charge.
   */
  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    schema: z.ZodType<T>,
    body?: unknown
  ): Promise<T> {
    if (!this.apiKey) {
      throw new PeyError('PEY_API_KEY is not configured', { status: 500, type: 'NOT_CONFIGURED' });
    }

    for (let attempt = 0; ; attempt++) {
      const startedAt = Date.now();
      let response: Response;

      try {
        response = await fetch(`${this.baseUrl}${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (error) {
        logEvent('pey.request', {
          method,
          path: logPath(path),
          attempt,
          outcome: 'network_error',
          durationMs: Date.now() - startedAt,
        });

        if (method === 'GET' && attempt < this.maxRetries) {
          await this.sleep(backoffMs(attempt, null));
          continue;
        }

        throw new PeyError(`Pey request failed: ${errorMessage(error)}`, {
          status: 0,
          type: 'NETWORK_ERROR',
        });
      }

      const raw = await response.text();
      const parsedError = response.ok ? null : parseError(raw);
      const requestId = parsedError?.requestId ?? response.headers.get('x-request-id');

      logEvent('pey.request', {
        method,
        path: logPath(path),
        attempt,
        status: response.status,
        requestId,
        ...(parsedError?.type ? { errorType: parsedError.type } : {}),
        durationMs: Date.now() - startedAt,
      });

      if (!response.ok) {
        if (RETRYABLE_STATUSES.has(response.status) && attempt < this.maxRetries) {
          await this.sleep(backoffMs(attempt, response.headers.get('retry-after')));
          continue;
        }

        throw new PeyError(
          parsedError?.message || `Pey request failed with status ${response.status}`,
          { status: response.status, type: parsedError?.type ?? 'HTTP_ERROR', requestId }
        );
      }

      const parsed = schema.safeParse(safeJson(raw));

      if (!parsed.success) {
        throw new PeyError(`Unexpected Pey response for ${method} ${logPath(path)}`, {
          status: response.status,
          type: 'INVALID_RESPONSE',
          requestId,
        });
      }

      return parsed.data;
    }
  }
}

/**
 * Local checks shared by the HTTP client and the rehearsal fake, so a
 * rehearsal fails exactly where production would. Returns the expiration to
 * send.
 */
export function validatePushInput(input: PushChargeInput): number {
  toPesos(input.amountCents);

  if (!/^[0-9]{10}$/.test(input.phoneNumber)) {
    throw invalidParameter('phoneNumber must be exactly ten digits');
  }

  const expiration = input.expirationSeconds ?? MIN_EXPIRATION_SECONDS;

  if (!Number.isInteger(expiration) || expiration < MIN_EXPIRATION_SECONDS) {
    throw invalidParameter(`expiration must be at least ${MIN_EXPIRATION_SECONDS} seconds`);
  }

  return expiration;
}

/** See `validatePushInput`. Returns the expiration to send. */
export function validateQrInput(input: QrInput): number {
  toPesos(input.amountCents);

  const expiration = input.expirationSeconds;

  if (!Number.isInteger(expiration) || (expiration !== 0 && expiration < MIN_EXPIRATION_SECONDS)) {
    throw invalidParameter(
      `expiration must be 0 (never) or at least ${MIN_EXPIRATION_SECONDS} seconds`
    );
  }

  return expiration;
}

/** See `validatePushInput`. */
export function validatePaymentLinkInput(input: PaymentLinkInput): void {
  toPesos(input.amountCents);

  for (const [name, value] of [
    ['successUrl', input.successUrl],
    ['backUrl', input.backUrl],
  ] as const) {
    if (!isHttpsUrl(value)) {
      throw invalidParameter(`${name} must be an HTTPS URL`);
    }
  }
}

function toPesos(cents: number): number {
  try {
    return centsToPesos(cents);
  } catch (error) {
    throw invalidParameter(errorMessage(error));
  }
}

function truncateConcept(concept: string): string {
  return Array.from(concept.trim()).slice(0, CONCEPT_MAX_LENGTH).join('');
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function invalidParameter(message: string): PeyError {
  return new PeyError(message, { status: 400, type: 'INVALID_PARAMETER' });
}

/** Exponential backoff, or Pey's `Retry-After` (seconds) when present, capped at `MAX_BACKOFF_MS`. */
function backoffMs(attempt: number, retryAfter: string | null): number {
  const seconds = retryAfter === null ? NaN : Number(retryAfter);

  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_BACKOFF_MS);
  }

  return Math.min(BASE_BACKOFF_MS * 2 ** attempt, MAX_BACKOFF_MS);
}

/** Transaction ids are not secret, but keep log lines groupable by route. */
function logPath(path: string): string {
  return path.startsWith('/transaction/') ? '/transaction/{id}' : path;
}

function parseError(raw: string): { message?: string; type?: string; requestId?: string } | null {
  const parsed = errorBody.safeParse(safeJson(raw));
  return parsed.success ? parsed.data.error : null;
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
