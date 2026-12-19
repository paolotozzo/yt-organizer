import type { Request } from 'firebase-functions/v2/https';
import type { Response } from 'express';
import { logger } from 'firebase-functions';

import {
  exchangeSignInCode,
  GoogleUnavailableError,
  InvalidGrantError,
  refreshWebTokens,
  revokeGoogleToken,
  type WebOAuthClient,
} from './googleWebOAuth';
import {
  buildClearedSessionCookie,
  buildSessionCookie,
  openWebSession,
  readSessionCookie,
  sealWebSession,
} from './webSessionCookie';

/**
 * The web app's sign-in, served at /api/web-session/<action> on the web app's own site:
 *
 * - `sign-in`: swaps the code from Google's popup for tokens and starts the session cookie.
 * - `token`: a fresh access token from the session, at every launch and every hour.
 * - `sign-out`: ends the session on this browser; VidBento keeps its access to the account.
 * - `disconnect`: removes VidBento's access from the Google account, then ends the session.
 *
 * Every action is a POST with the `X-VidBento-Client: web` header. Other sites' pages can't add
 * that header without the browser asking first (a CORS preflight, which this never allows), so
 * together with the SameSite cookie no other site can act on someone's session.
 */

export const WEB_CLIENT_HEADER = 'x-vidbento-client';

export type WebSessionSettings = {
  oauthClient: WebOAuthClient;
  sessionKey: Buffer;
};

type ErrorCode = 'signed_out' | 'revoked' | 'google_unavailable' | 'bad_request';

const ERROR_STATUS: Record<ErrorCode, number> = {
  signed_out: 401,
  revoked: 401,
  google_unavailable: 502,
  bad_request: 400,
};

export async function handleWebSessionRequest(
  request: Request,
  response: Response,
  settings: WebSessionSettings,
): Promise<void> {
  // Firebase Hosting removes Set-Cookie from any answer not marked private, which would drop the
  // session cookie and sign the person out on every reload.
  response.set('Cache-Control', 'private, no-store');

  if (request.method !== 'POST' || request.get(WEB_CLIENT_HEADER) !== 'web') {
    sendError(response, 'bad_request');
    return;
  }

  const action = request.path.split('/').pop();

  try {
    switch (action) {
      case 'sign-in':
        await signIn(request, response, settings);
        return;
      case 'token':
        await renewToken(request, response, settings);
        return;
      case 'sign-out':
        response.set('Set-Cookie', buildClearedSessionCookie()).status(204).send();
        return;
      case 'disconnect':
        await disconnect(request, response, settings);
        return;
      default:
        sendError(response, 'bad_request');
    }
  } catch (error) {
    if (error instanceof InvalidGrantError) {
      response.set('Set-Cookie', buildClearedSessionCookie());
      sendError(response, action === 'sign-in' ? 'bad_request' : 'revoked');
      return;
    }

    if (error instanceof GoogleUnavailableError) {
      logger.warn('Google was unavailable for a web session request', error);
      sendError(response, 'google_unavailable');
      return;
    }

    throw error;
  }
}

async function signIn(
  request: Request,
  response: Response,
  { oauthClient, sessionKey }: WebSessionSettings,
): Promise<void> {
  const code: unknown = request.body?.code;

  if (typeof code !== 'string' || !code) {
    sendError(response, 'bad_request');
    return;
  }

  const { tokens, refreshToken } = await exchangeSignInCode(oauthClient, code);
  response
    .set('Set-Cookie', buildSessionCookie(sealWebSession({ refreshToken }, sessionKey)))
    .json(tokens);
}

async function renewToken(
  request: Request,
  response: Response,
  { oauthClient, sessionKey }: WebSessionSettings,
): Promise<void> {
  const session = openWebSession(readSessionCookie(request.get('cookie')), sessionKey);

  if (!session) {
    sendError(response, 'signed_out');
    return;
  }

  const tokens = await refreshWebTokens(oauthClient, session.refreshToken);
  // Sent again so the cookie's lifetime starts over with every use.
  response
    .set('Set-Cookie', buildSessionCookie(sealWebSession(session, sessionKey)))
    .json(tokens);
}

async function disconnect(
  request: Request,
  response: Response,
  { sessionKey }: WebSessionSettings,
): Promise<void> {
  const session = openWebSession(readSessionCookie(request.get('cookie')), sessionKey);

  if (session) {
    await revokeGoogleToken(session.refreshToken);
  }

  response.set('Set-Cookie', buildClearedSessionCookie()).status(204).send();
}

function sendError(response: Response, error: ErrorCode): void {
  response.status(ERROR_STATUS[error]).json({ error });
}
