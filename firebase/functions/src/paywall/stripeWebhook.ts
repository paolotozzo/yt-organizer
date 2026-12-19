import type { Response } from 'express';
import { logger } from 'firebase-functions';
import type { Request } from 'firebase-functions/v2/https';
import type Stripe from 'stripe';

import { revokeProOfPayment } from './entitlements';
import { getStripeClient, idOf } from './stripeClient';
import { grantProIfPaid } from './stripePurchases';

export type StripeWebhookSecrets = {
  secretKey: string;
  /** The endpoint's signing secret (whsec_...), from the webhook endpoint in Stripe. */
  webhookSecret: string;
};

/**
 * Stripe's events about Pro purchases, served at https://api.vidbento.com/stripe-webhook. This is
 * the only way Pro is granted for good (the return page's confirm is a shortcut for the same
 * check) and the only way it is taken away:
 *
 * - `checkout.session.completed` and `checkout.session.async_payment_succeeded`: grant Pro once
 *   the session is paid.
 * - `charge.refunded` (fully refunded) and `charge.dispute.closed` (lost): remove Pro.
 *
 * Events are verified with the endpoint's signing secret. Stripe retries anything but a 2xx, and
 * every handler can run twice without harm.
 */
export async function handleStripeWebhook(
  request: Request,
  response: Response,
  secrets: StripeWebhookSecrets,
): Promise<void> {
  if (request.method !== 'POST') {
    response.status(405).send('Method not allowed');
    return;
  }

  let event: Stripe.Event;

  try {
    event = getStripeClient(secrets.secretKey).webhooks.constructEvent(
      request.rawBody,
      request.get('stripe-signature') ?? '',
      secrets.webhookSecret,
    );
  } catch (error) {
    logger.warn('Rejected a Stripe event', error);
    response.status(400).send('Invalid signature');
    return;
  }

  await applyStripeEvent(event);
  response.status(200).json({ received: true });
}

async function applyStripeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const granted = await grantProIfPaid(event.data.object);
      logger.info('Checkout event', { type: event.type, session: event.data.object.id, granted });
      return;
    }
    case 'charge.refunded': {
      const charge = event.data.object;

      // A partial refund (e.g. a goodwill discount) keeps Pro.
      if (charge.refunded) {
        await revokeFor(idOf(charge.payment_intent), 'refunded');
      }
      return;
    }
    case 'charge.dispute.closed': {
      const dispute = event.data.object;

      if (dispute.status === 'lost') {
        await revokeFor(idOf(dispute.payment_intent), 'dispute_lost');
      }
      return;
    }
    default:
      logger.info('Ignored a Stripe event', { type: event.type });
  }
}

async function revokeFor(
  paymentIntentId: string | null,
  reason: 'refunded' | 'dispute_lost',
): Promise<void> {
  if (!paymentIntentId) {
    return;
  }

  const revokedCount = await revokeProOfPayment(paymentIntentId, reason);
  logger.info('Removed Pro', { paymentIntentId, reason, revokedCount });
}
