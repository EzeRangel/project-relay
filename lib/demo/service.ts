import { logEvent } from '../log';
import type { PeyClient } from '../pey/client';
import type { IChargeRepository } from '../../repositories/interfaces/IChargeRepository';

/** The public QR always asks for one cent: Pey has no sandbox. */
export const DEMO_QR_AMOUNT_CENTS = 1;
export const DEMO_QR_CONCEPT = 'Demo Relay';

export interface DemoQr {
  chargeId: number;
  amountCents: number;
  concept: string;
  /** The CoDi payload a bank app reads. */
  qrString: string;
  /** Pey's PNG, base64, when it sent one. */
  qrImage: string | null;
}

export interface DemoServiceDeps {
  pey: PeyClient;
  chargeRepository: IChargeRepository;
  now?: () => Date;
}

/**
 * The public demo: the fixed QR the jury pays.
 *
 * Everything here is read-only for visitors except paying the QR, which is
 * the point of the demo.
 */
export class DemoService {
  private readonly pey: PeyClient;
  private readonly charges: IChargeRepository;
  private qrInFlight: Promise<DemoQr> | null = null;

  constructor(deps: DemoServiceDeps) {
    this.pey = deps.pey;
    this.charges = deps.chargeRepository;
  }

  /**
   * The fixed one-cent QR, created on first use and reused forever after
   * (`expiration: 0` makes it payable any number of times). Creating a QR
   * moves no money; concurrent first visits in one instance share one call.
   */
  async getDemoQr(): Promise<DemoQr> {
    const stored = await this.charges.findDemoQr();

    if (stored?.qrString) {
      return toDemoQr(stored);
    }

    if (!this.qrInFlight) {
      this.qrInFlight = this.createDemoQr().finally(() => {
        this.qrInFlight = null;
      });
    }

    return this.qrInFlight;
  }

  private async createDemoQr(): Promise<DemoQr> {
    const qr = await this.pey.createQr({
      amountCents: DEMO_QR_AMOUNT_CENTS,
      concept: DEMO_QR_CONCEPT,
      expirationSeconds: 0,
      generateImage: true,
    });

    const charge = await this.charges.create({
      commitmentId: null,
      method: 'codi_qr',
      amountCents: DEMO_QR_AMOUNT_CENTS,
      chargedAmountCents: DEMO_QR_AMOUNT_CENTS,
      concept: DEMO_QR_CONCEPT,
      peyChargeId: qr.id,
      qrString: qr.qrString,
      qrImage: qr.qrImage,
      status: 'pending',
      expiresAt: null,
    });

    logEvent('demo.qr.created', { chargeId: charge.id });
    return toDemoQr(charge);
  }
}

function toDemoQr(charge: {
  id: number;
  amountCents: number;
  concept: string;
  qrString: string | null;
  qrImage: string | null;
}): DemoQr {
  return {
    chargeId: charge.id,
    amountCents: charge.amountCents,
    concept: charge.concept,
    qrString: charge.qrString ?? '',
    qrImage: charge.qrImage,
  };
}
