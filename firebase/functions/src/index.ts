import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { deleteAccountData, findAccountsOfGoogleUser } from './accountData';
import {
  firebaseUserIdOfGoogleAccount,
  InvalidGoogleTokenError,
  readGoogleUserId,
} from './googleSignIn';
import { handleCheckoutRequest } from './paywall/checkoutRequests';
import { startTrialIfNew } from './paywall/entitlements';
import { handleStripeWebhook } from './paywall/stripeWebhook';
import { readSecurityEventToken, SECURITY_EVENT_TYPES } from './securityEvents';
import { removeTopicChannelsOfInactiveAccounts } from './topicChannelCleanup';
import { fetchFeedReply, isValidFeedId, UNCACHED } from './uploadsFeedCache';
import { handleWebSessionRequest } from './webSession';
import { readSessionKey } from './webSessionCookie';

initializeApp();

const REGION = 'europe-west1';

/**
 * The "Web client" OAuth client of the Cloud project ty-organizer (Google Auth Platform >
 * Clients). Its ID is public; its secret is the Firebase secret GOOGLE_WEB_CLIENT_SECRET.
 */
const GOOGLE_WEB_CLIENT_ID =
  '1036670238058-qbs1dnuu6vsiankrgg5ra8atp1rk2dbq.apps.googleusercontent.com';
const googleWebClientSecret = defineSecret('GOOGLE_WEB_CLIENT_SECRET');
/** 32 random bytes, base64-encoded, that seal the web sign-in cookie (see webSessionCookie.ts). */
const webSessionKey = defineSecret('WEB_SESSION_KEY');
/** Stripe's secret API key (Dashboard > Developers > API keys), a restricted key is enough. */
const stripeSecretKey = defineSecret('STRIPE_SECRET_KEY');
/** The signing secret (whsec_...) of the Stripe webhook endpoint for `stripeWebhook` below. */
const stripeWebhookSecret = defineSecret('STRIPE_WEBHOOK_SECRET');

/**
 * Accounts not seen for this long lose their cloud copy, as housekeeping: people who stopped
 * using VidBento. The app records `lastSeenAt` on the account's record each time it connects (see
 * src/features/sync/cloudSyncFirestore.ts in the app). Revoked access is handled at once by
 * `securityEvents` below, so a long trip or an illness never costs anyone their data.
 */
const INACTIVE_ACCOUNT_MAX_AGE_DAYS = 365;
/** Firestore queries are paged so one run never holds too many accounts in memory. */
const ACCOUNTS_PER_PAGE = 100;

/**
 * Daily: deletes the cloud data of accounts inactive for a year, record and stores included, and
 * removes the channel ids from the cloud topics of accounts inactive for 30 days (see
 * topicChannelCleanup.ts). The data on their devices is untouched; a device that comes back
 * uploads its copy again, its topic channels once it has checked them with YouTube.
 */
export const deleteInactiveAccounts = onSchedule(
  { schedule: 'every day 03:00', timeZone: 'Etc/UTC', region: REGION },
  async () => {
    const firestore = getFirestore();
    const cutoff = Timestamp.fromMillis(
      Date.now() - INACTIVE_ACCOUNT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000,
    );
    let deletedCount = 0;

    for (;;) {
      const inactiveAccounts = await firestore
        .collection('users')
        .where('lastSeenAt', '<', cutoff)
        .limit(ACCOUNTS_PER_PAGE)
        .get();

      if (inactiveAccounts.empty) {
        break;
      }

      for (const account of inactiveAccounts.docs) {
        await firestore.recursiveDelete(account.ref);
        deletedCount += 1;
      }
    }

    logger.info(`Deleted the cloud data of ${deletedCount} inactive accounts`);

    const topicChannelsRemovedCount = await removeTopicChannelsOfInactiveAccounts(
      INACTIVE_ACCOUNT_MAX_AGE_DAYS,
    );
    logger.info(`Removed the topic channels of ${topicChannelsRemovedCount} inactive accounts`);
  },
);

/**
 * Receives Google's Cross-Account Protection events. When a person removes VidBento's access
 * from their Google Account, Google sends `tokens-revoked`, and the account's cloud copy is
 * deleted right away, as YouTube's policies ask (within 30 days of such a revocation). Served
 * at https://api.vidbento.com/security-events through Firebase Hosting.
 */
export const securityEvents = onRequest({ region: REGION }, async (request, response) => {
  if (request.method !== 'POST') {
    response.status(405).send('Method not allowed');
    return;
  }

  // Google posts the token as the whole body (application/secevent+jwt), which isn't parsed.
  const token =
    request.rawBody?.toString() ?? (typeof request.body === 'string' ? request.body : '');
  let events;

  try {
    events = await readSecurityEventToken(token.trim());
  } catch (error) {
    logger.warn('Rejected a security event token', error);
    response.status(400).send('Invalid security event token');
    return;
  }

  for (const event of events) {
    logger.info('Security event', { type: event.type, googleUserId: event.googleUserId });

    if (event.type === SECURITY_EVENT_TYPES.tokensRevoked && event.googleUserId) {
      const accounts = await findAccountsOfGoogleUser(event.googleUserId);
      await Promise.all(accounts.map(deleteAccountData));
      logger.info(`Deleted the cloud data of ${accounts.length} accounts after revocation`);
    }
  }

  response.status(202).send();
});

/**
 * Signs the app in to Firebase: takes the Google tokens of its YouTube sign-in and answers with a
 * Firebase custom token for that Google account's Firebase user. Served at
 * https://api.vidbento.com/sign-in through Firebase Hosting. Used instead of Firebase's Google
 * provider so that Google sends its revocation events to `securityEvents` above.
 */
export const signIn = onRequest({ region: REGION }, async (request, response) => {
  if (request.method !== 'POST') {
    response.status(405).send('Method not allowed');
    return;
  }

  let googleUserId;

  try {
    googleUserId = await readGoogleUserId(request.body ?? {});
  } catch (error) {
    if (error instanceof InvalidGoogleTokenError) {
      logger.warn('Rejected a sign-in', error);
      response.status(401).json({ error: 'invalid_google_token' });
      return;
    }
    throw error;
  }

  const firebaseUserId = firebaseUserIdOfGoogleAccount(googleUserId);
  // A Google account's trial starts at its first sign-in on any device (see paywall/).
  await startTrialIfNew(firebaseUserId);
  const customToken = await getAuth().createCustomToken(firebaseUserId);
  response.json({ customToken });
});

/**
 * The web app's sign-in: Google's sign-in code in, tokens out, with the refresh token kept in a
 * sealed cookie. Served at /api/web-session/* on the web app's site (see webSession.ts).
 */
export const webSession = onRequest(
  { region: REGION, secrets: [googleWebClientSecret, webSessionKey] },
  (request, response) =>
    handleWebSessionRequest(request, response, {
      oauthClient: { clientId: GOOGLE_WEB_CLIENT_ID, clientSecret: googleWebClientSecret.value() },
      sessionKey: readSessionKey(webSessionKey.value()),
    }),
);

/**
 * YouTube's public uploads feed of a channel, for the web app, which browsers can't fetch from
 * YouTube themselves. Good answers are cached by Hosting's CDN and shared by every web user.
 * Served at /api/feed?id=<channel or upload playlist id> on the web app's site.
 */
export const uploadsFeed = onRequest(
  { region: REGION, memory: '256MiB', maxInstances: 10 },
  async (request, response) => {
    const feedId = request.query.id;

    if (request.method !== 'GET' || !isValidFeedId(feedId)) {
      response.set('Cache-Control', UNCACHED).status(400).send('Expected ?id=<channel id>');
      return;
    }

    const reply = await fetchFeedReply(feedId);
    response.set('Cache-Control', reply.cacheControl).set('Content-Type', reply.contentType);

    if (reply.retryAfter) {
      response.set('Retry-After', reply.retryAfter);
    }

    response.status(reply.status).send(reply.body);
  },
);

/**
 * The web app's purchase of VidBento Pro through Stripe Checkout (see paywall/checkoutRequests.ts).
 * Served at /api/checkout/* on the web app's site.
 */
export const checkout = onRequest(
  { region: REGION, secrets: [stripeSecretKey] },
  (request, response) => handleCheckoutRequest(request, response, stripeSecretKey.value()),
);

/**
 * Stripe's events about Pro purchases, refunds and disputes (see paywall/stripeWebhook.ts).
 * Served at https://api.vidbento.com/stripe-webhook through Firebase Hosting.
 */
export const stripeWebhook = onRequest(
  { region: REGION, secrets: [stripeSecretKey, stripeWebhookSecret] },
  (request, response) =>
    handleStripeWebhook(request, response, {
      secretKey: stripeSecretKey.value(),
      webhookSecret: stripeWebhookSecret.value(),
    }),
);
