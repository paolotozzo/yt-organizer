import type { Response } from 'express';
import { getAuth } from 'firebase-admin/auth';
import { logger } from 'firebase-functions';
import type { Request } from 'firebase-functions/v2/https';

import { hasPro } from './entitlements';
import { readPaywallConfig } from './paywallConfig';
import { getStripeClient } from './stripeClient';
import { buyerOfCheckoutSession, FIREBASE_USER_METADATA_KEY, grantProIfPaid } from './stripePurchases';

/**
 * The web app's purchase of Pro, served at /api/checkout/<action> on the web app's own site.
 * Every action is a POST with the person's Firebase ID token as `Authorization: Bearer <token>`:
 *
 * - `start`: creates a Stripe Checkout session for the signed-in account and answers its URL.
 * - `confirm`: on the page Stripe returns to, checks the session with Stripe and grants Pro at
 *   once, so the person never waits for the webhook. The webhook grants it anyway.
 *
 * Only the web app sells Pro: the Android, TV and iPhone apps may not link to a web purchase.
 */

/** Pages Stripe may send the buyer back to: the web app and its local preview. */
const RETURN_ORIGINS = new Set([
  'https://app.vidbento.com',
  'https://vidbento-app.web.app',
  'http://localhost:5002',
]);
const DEFAULT_RETURN_ORIGIN = 'https://app.vidbento.com';
/** The web app's Pro screen (src/app/(inbox)/pro.tsx). */
const PRO_SCREEN_PATH = '/pro';

type ErrorCode = 'signed_out' | 'bad_request' | 'already_pro' | 'not_for_sale';

const ERROR_STATUS: Record<ErrorCode, number> = {
  signed_out: 401,
  bad_request: 400,
  already_pro: 409,
  not_for_sale: 503,
};

export async function handleCheckoutRequest(
  request: Request,
  response: Response,
  stripeSecretKey: string,
): Promise<void> {
  response.set('Cache-Control', 'private, no-store');

  if (request.method !== 'POST') {
    sendError(response, 'bad_request');
    return;
  }

  const buyer = await readSignedInUser(request);

  if (!buyer) {
    sendError(response, 'signed_out');
    return;
  }

  const action = request.path.split('/').filter(Boolean).pop();

  if (action === 'start') {
    await startCheckout(request, response, buyer, stripeSecretKey);
  } else if (action === 'confirm') {
    await confirmCheckout(request, response, buyer, stripeSecretKey);
  } else {
    sendError(response, 'bad_request');
  }
}

async function startCheckout(
  request: Request,
  response: Response,
  buyer: string,
  stripeSecretKey: string,
): Promise<void> {
  const config = await readPaywallConfig();

  if (!config.paywallEnabled || !config.stripePriceId) {
    sendError(response, 'not_for_sale');
    return;
  }

  if (await hasPro(buyer)) {
    sendError(response, 'already_pro');
    return;
  }

  const returnOrigin = readReturnOrigin(request);
  const session = await getStripeClient(stripeSecretKey).checkout.sessions.create({
    mode: 'payment',
    line_items: [{ price: config.stripePriceId, quantity: 1 }],
    managed_payments: { enabled: config.stripeManagedPayments },
    client_reference_id: buyer,
    metadata: { [FIREBASE_USER_METADATA_KEY]: buyer },
    payment_intent_data: { metadata: { [FIREBASE_USER_METADATA_KEY]: buyer } },
    locale: 'auto',
    success_url: `${returnOrigin}${PRO_SCREEN_PATH}?checkout={CHECKOUT_SESSION_ID}`,
    cancel_url: `${returnOrigin}${PRO_SCREEN_PATH}`,
  });

  logger.info('Started a checkout', { buyer, session: session.id });
  response.json({ url: session.url });
}

async function confirmCheckout(
  request: Request,
  response: Response,
  buyer: string,
  stripeSecretKey: string,
): Promise<void> {
  const sessionId: unknown = request.body?.sessionId;

  if (typeof sessionId !== 'string' || !sessionId.startsWith('cs_')) {
    sendError(response, 'bad_request');
    return;
  }

  const session = await getStripeClient(stripeSecretKey).checkout.sessions.retrieve(sessionId);

  // Someone else's session would grant Pro to its buyer, not to this account; refuse it.
  if (buyerOfCheckoutSession(session) !== buyer) {
    sendError(response, 'bad_request');
    return;
  }

  const isPro = (await grantProIfPaid(session)) || (await hasPro(buyer));
  response.json({ isPro, paymentStatus: session.payment_status });
}

/** The Firebase uid of the request's ID token, or null when it has none or it isn't valid. */
async function readSignedInUser(request: Request): Promise<string | null> {
  const [scheme, idToken] = (request.get('authorization') ?? '').split(' ');

  if (scheme !== 'Bearer' || !idToken) {
    return null;
  }

  try {
    const { uid } = await getAuth().verifyIdToken(idToken);
    return uid;
  } catch (error) {
    logger.warn('Rejected a checkout request', error);
    return null;
  }
}

function readReturnOrigin(request: Request): string {
  const origin = request.get('origin');
  return origin && RETURN_ORIGINS.has(origin) ? origin : DEFAULT_RETURN_ORIGIN;
}

function sendError(response: Response, code: ErrorCode): void {
  response.status(ERROR_STATUS[code]).json({ error: code });
}
