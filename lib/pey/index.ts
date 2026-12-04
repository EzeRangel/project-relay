import { HttpPeyClient, type PeyClient } from './client';
import { FakePeyClient } from './fake';

export * from './client';
export { FakePeyClient } from './fake';

type PeyEnv = Record<string, string | undefined>;

let rehearsalClient: FakePeyClient | null = null;

/**
 * The Pey client for this process.
 *
 * `REHEARSAL=1` returns one shared in-memory fake, so a rehearsal can create a
 * push in one request and simulate its payment in another. Anything else
 * talks to the real API, which moves real money.
 */
export function createPeyClient(env: PeyEnv = process.env): PeyClient {
  if (env.REHEARSAL === '1') {
    rehearsalClient ??= new FakePeyClient();
    return rehearsalClient;
  }

  return new HttpPeyClient({
    apiKey: env.PEY_API_KEY ?? '',
    bankAccountId: env.PEY_BANK_ACCOUNT_ID,
  });
}
