import { buildVidbentoApiUrl } from '@/config/vidbentoApi';
import { loadCloudBackend } from '@/features/sync/cloudBackend';

/**
 * The web app's purchase of Pro on VidBento's server (firebase/functions/src/paywall), which
 * creates the Stripe Checkout session and confirms it on return. Only the web app sells Pro.
 */

export class CheckoutError extends Error {
  constructor(readonly code: string) {
    super(`Checkout failed: ${code}`);
  }
}

async function postCheckout<Answer>(action: 'start' | 'confirm', body: object): Promise<Answer> {
  const backend = await loadCloudBackend();
  const idToken = await backend.getFirebaseIdToken();
  const response = await fetch(buildVidbentoApiUrl(`/checkout/${action}`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const answer = (await response.json().catch(() => ({}))) as { error?: string };
    throw new CheckoutError(answer.error ?? `http_${response.status}`);
  }

  return (await response.json()) as Answer;
}

/** The Stripe Checkout page to send the person to. */
export async function startCheckout(): Promise<string> {
  const { url } = await postCheckout<{ url: string }>('start', {});
  return url;
}

/** Asks the server to check the session Stripe returned from; true once Pro is granted. */
export async function confirmCheckout(sessionId: string): Promise<boolean> {
  const { isPro } = await postCheckout<{ isPro: boolean }>('confirm', { sessionId });
  return isPro;
}
