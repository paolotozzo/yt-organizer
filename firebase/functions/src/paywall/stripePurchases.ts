import type Stripe from 'stripe';

import { grantProFromStripe } from './entitlements';
import { idOf } from './stripeClient';

/** Checkout sessions carry the buyer's Firebase uid here and in `client_reference_id`. */
export const FIREBASE_USER_METADATA_KEY = 'firebaseUserId';

/**
 * The buyer of a checkout session, as the server set it when creating the session. The Stripe
 * account sells other products too; their sessions have no VidBento buyer and are left alone.
 */
export function buyerOfCheckoutSession(session: Stripe.Checkout.Session): string | null {
  const buyer = session.metadata?.[FIREBASE_USER_METADATA_KEY];
  return buyer && buyer === session.client_reference_id ? buyer : null;
}

/**
 * Grants Pro for a checkout session once Stripe has the money. Card payments are paid when the
 * session completes; slower methods (e.g. bank debits) are paid later, with their own event.
 * Returns whether the session granted Pro.
 */
export async function grantProIfPaid(session: Stripe.Checkout.Session): Promise<boolean> {
  const buyer = buyerOfCheckoutSession(session);

  if (session.mode !== 'payment' || session.payment_status !== 'paid' || !buyer) {
    return false;
  }

  await grantProFromStripe(buyer, {
    checkoutSessionId: session.id,
    paymentIntentId: idOf(session.payment_intent),
    customerId: idOf(session.customer),
    amountTotal: session.amount_total,
    currency: session.currency,
    livemode: session.livemode,
  });
  return true;
}
