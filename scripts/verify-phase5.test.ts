/**
 * Manual verification for Phase 5. Not part of the suite: it only runs when
 * VERIFY_PHASE5=1, and it writes to the database in DATABASE_URL while asking
 * the real Pey API about pending transactions.
 *
 * It is intentionally not an ephemeral Neon branch: the point is to heal the
 * real `dev` charge that was paid before the webhook recorded payments.
 */
import { describe, expect, it } from 'vitest';
import * as dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleChargeRepository } from '../repositories/drizzle/DrizzleChargeRepository';
import { drizzlePaymentsTransaction } from '../repositories/drizzle/drizzlePaymentsTransaction';
import { KapsoClient } from '../lib/kapso/client';
import { createPeyClient } from '../lib/pey';
import { PaymentsService } from '../lib/payments/service';
import { createKapsoClientNotifier } from '../lib/notifications/kapsoClientNotifier';

dotenv.config({ path: '.env.local', quiet: true });

const enabled = process.env.VERIFY_PHASE5 === '1';

describe.runIf(enabled)('Phase 5 manual verification (real Pey and DATABASE_URL)', () => {
  it('refreshes pending charges and records any payment already approved', async () => {
    const ownerPhone = process.env.DEMO_OWNER_PHONE ?? '';
    const db = drizzle({ client: new Pool({ connectionString: process.env.DATABASE_URL! }) });
    const messenger = ownerPhone
      ? new KapsoClient({
          apiKey: process.env.KAPSO_API_KEY ?? '',
          phoneNumberId: process.env.KAPSO_PHONE_NUMBER_ID ?? '',
        })
      : null;

    const service = new PaymentsService({
      pey: createPeyClient(),
      chargeRepository: new DrizzleChargeRepository(db),
      transaction: drizzlePaymentsTransaction(db),
      notifyOwner: messenger
        ? async (text) => {
            await messenger.sendText(ownerPhone, text);
          }
        : undefined,
      // Wired on purpose (client notifications track, Dec 11): this harness
      // records real payments by polling. Without the notifier, a payment it
      // records first would make the later webhook a duplicate and the client
      // would never be told. Running it may message a real client.
      notifyClient: createKapsoClientNotifier(process.env)?.notify,
    });

    const result = await service.refreshPendingPayments();
    console.log(JSON.stringify(result, null, 2));

    expect(Number.isInteger(result.checked)).toBe(true);
  }, 60_000);
});
