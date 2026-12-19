import Stripe from 'stripe';

let stripeClient: { secretKey: string; client: Stripe } | null = null;

/** One Stripe client per function instance, made on first use with the secret key it is given. */
export function getStripeClient(secretKey: string): Stripe {
  if (stripeClient?.secretKey !== secretKey) {
    stripeClient = { secretKey, client: new Stripe(secretKey) };
  }

  return stripeClient.client;
}

/** The id of an expandable Stripe field, which is either the id or the expanded object. */
export function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) {
    return null;
  }

  return typeof value === 'string' ? value : value.id;
}
