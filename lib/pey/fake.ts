import {
  PeyError,
  validatePaymentLinkInput,
  validatePushInput,
  validateQrInput,
  type PaymentLinkInput,
  type PaymentLinkResult,
  type PeyClient,
  type PeyTransaction,
  type PushChargeInput,
  type PushChargeResult,
  type QrInput,
  type QrResult,
} from './client';

export type FakePeyCall =
  | { method: 'createPushCharge'; input: PushChargeInput }
  | { method: 'createQr'; input: QrInput }
  | { method: 'createPaymentLink'; input: PaymentLinkInput }
  | { method: 'getTransaction'; input: { id: string } };

/**
 * In-memory Pey for `REHEARSAL=1`.
 *
 * Validates input exactly like the real client, so a rehearsal fails where
 * production would, but never touches the network or real money. Payments
 * are simulated with `pay()`.
 */
export class FakePeyClient implements PeyClient {
  readonly calls: FakePeyCall[] = [];
  private readonly transactions = new Map<string, PeyTransaction>();
  private sequence = 0;
  private nextPushError: PeyError | null = null;

  async createPushCharge(input: PushChargeInput): Promise<PushChargeResult> {
    validatePushInput(input);
    this.calls.push({ method: 'createPushCharge', input });

    if (this.nextPushError) {
      const error = this.nextPushError;
      this.nextPushError = null;
      throw error;
    }

    const transactionId = this.nextId('FAKETXN');
    const codiId = String(this.sequence).padStart(20, '0');

    this.transactions.set(transactionId, {
      id: transactionId,
      status: 'PENDING',
      amountCents: input.amountCents,
      paymentMethod: 'CODI',
      payableType: 'API_CODI_PN',
      payableId: codiId,
      datePaid: null,
    });

    return { transactionId, codiId };
  }

  async createQr(input: QrInput): Promise<QrResult> {
    validateQrInput(input);
    this.calls.push({ method: 'createQr', input });

    const id = this.nextId('FAKEQR');
    return { id, qrString: JSON.stringify({ fake: true, id, amount: input.amountCents }), qrImage: null };
  }

  async createPaymentLink(input: PaymentLinkInput): Promise<PaymentLinkResult> {
    validatePaymentLinkInput(input);
    this.calls.push({ method: 'createPaymentLink', input });

    const id = this.nextId('FAKELINK');
    return { id, url: `https://example.invalid/pay/${id}` };
  }

  async getTransaction(id: string): Promise<PeyTransaction> {
    this.calls.push({ method: 'getTransaction', input: { id } });

    const transaction = this.transactions.get(id);

    if (!transaction) {
      throw new PeyError('Transaction not found', { status: 404, type: 'NOT_FOUND' });
    }

    return { ...transaction };
  }

  /** Push transaction ids, oldest first: what a rehearsal pays. */
  transactionIds(): string[] {
    return [...this.transactions.keys()];
  }

  /** Simulates the payer approving a push. */
  pay(transactionId: string, datePaid: Date = new Date()): PeyTransaction {
    const transaction = this.transactions.get(transactionId);

    if (!transaction) {
      throw new PeyError('Transaction not found', { status: 404, type: 'NOT_FOUND' });
    }

    const paid = { ...transaction, status: 'PAID' as const, datePaid };
    this.transactions.set(transactionId, paid);
    return { ...paid };
  }

  /** Makes the next push fail, to rehearse the QR/link fallback. */
  failNextPush(error: PeyError): void {
    this.nextPushError = error;
  }

  private nextId(prefix: string): string {
    this.sequence += 1;
    return `${prefix}${String(this.sequence).padStart(6, '0')}`;
  }
}
