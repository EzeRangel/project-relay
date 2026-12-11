import { KapsoClient, type KapsoClientConfig } from '../kapso/client';
import { createClientNotifier, type ClientMessenger, type ClientNotifier } from './clientNotifier';

/**
 * A hung Kapso request must not hold a webhook open: the owner's message is
 * already out, so the client send gets five seconds at most.
 */
export const CLIENT_NOTIFY_TIMEOUT_MS = 5_000;

type KapsoEnv = Record<string, string | undefined>;

/**
 * The client notifier every real entry point uses, on its own Kapso client
 * with the short timeout. Returns null without Kapso configuration, so the
 * services that take it are still built and simply never message a client.
 */
export function createKapsoClientNotifier(
  env: KapsoEnv,
  makeClient: (config: KapsoClientConfig) => ClientMessenger = (config) => new KapsoClient(config)
): ClientNotifier | null {
  const apiKey = env.KAPSO_API_KEY ?? '';
  const phoneNumberId = env.KAPSO_PHONE_NUMBER_ID ?? '';

  if (!apiKey || !phoneNumberId) {
    return null;
  }

  return createClientNotifier(
    makeClient({ apiKey, phoneNumberId, timeoutMs: CLIENT_NOTIFY_TIMEOUT_MS })
  );
}
