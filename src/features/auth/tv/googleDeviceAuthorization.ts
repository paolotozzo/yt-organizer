import { monitoredFetch } from '@/features/network/monitoredFetch';

import type { DeviceCodePrompt } from '../authSession';
import { i18n } from '@/i18n/i18n';

/**
 * Google's OAuth 2.0 flow for TVs and limited-input devices: the TV shows a short code, and the
 * person enters it at google.com/device on their phone or computer to approve the app.
 * https://developers.google.com/identity/protocols/oauth2/limited-input-device
 *
 * Only a few scopes are allowed in this flow (openid, email, profile, youtube, youtube.readonly,
 * drive.appdata and drive.file), so the TV app can't ask for the phone app's full scope list.
 */

const DEVICE_CODE_ENDPOINT = 'https://oauth2.googleapis.com/device/code';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
const USER_INFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const DEVICE_CODE_GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:device_code';

/** Google asks clients to wait this much longer between polls each time it answers slow_down. */
const SLOW_DOWN_EXTRA_SECONDS = 5;

export type GoogleDeviceClient = {
  clientId: string;
  clientSecret: string;
};

export type DeviceAuthorization = DeviceCodePrompt & {
  deviceCode: string;
  pollIntervalSeconds: number;
};

export type GoogleTokens = {
  accessToken: string;
  /** Epoch milliseconds. */
  accessTokenExpiresAt: number;
  /** Google returns one when the person approves the app, not when a token is refreshed. */
  refreshToken: string | null;
  grantedScopes: string[];
  /** The OpenID Connect ID token, when Google sends one; it signs the person in to Firebase. */
  idToken: string | null;
};

export type GoogleUserProfile = {
  id: string;
  name: string | null;
  email: string;
  photoUrl: string | null;
};

/** An expected end of the device flow, with a message that can be shown as is. */
export class DeviceAuthorizationError extends Error {
  constructor(
    readonly reason: 'denied' | 'expired' | 'failed',
    message: string,
  ) {
    super(message);
    this.name = 'DeviceAuthorizationError';
  }
}

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
  error?: string;
  error_description?: string;
};

export async function requestDeviceAuthorization(
  client: GoogleDeviceClient,
  scopes: readonly string[],
  now: () => number = Date.now,
): Promise<DeviceAuthorization> {
  const response = await postForm(DEVICE_CODE_ENDPOINT, {
    client_id: client.clientId,
    scope: scopes.join(' '),
  });
  const body = (await response.json()) as {
    device_code?: string;
    user_code?: string;
    verification_url?: string;
    expires_in?: number;
    interval?: number;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !body.device_code || !body.user_code || !body.verification_url) {
    throw new DeviceAuthorizationError(
      'failed',
      i18n.t('auth.device.startFailed', {
        detail: body.error_description ?? body.error ?? response.status,
      }),
    );
  }

  return {
    deviceCode: body.device_code,
    userCode: body.user_code,
    verificationUrl: body.verification_url,
    expiresAt: now() + (body.expires_in ?? 1800) * 1000,
    pollIntervalSeconds: body.interval ?? 5,
  };
}

type PollingDependencies = {
  now?: () => number;
  wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
};

/**
 * Asks Google every few seconds whether the person approved the code yet, until they approve
 * it, deny it, the code expires, or `signal` aborts (which rejects with an AbortError).
 */
export async function waitForDeviceApproval(
  client: GoogleDeviceClient,
  authorization: DeviceAuthorization,
  signal: AbortSignal,
  { now = Date.now, wait = waitUnlessAborted }: PollingDependencies = {},
): Promise<GoogleTokens> {
  let pollIntervalSeconds = authorization.pollIntervalSeconds;

  while (now() < authorization.expiresAt) {
    await wait(pollIntervalSeconds * 1000, signal);

    const response = await postForm(
      TOKEN_ENDPOINT,
      {
        client_id: client.clientId,
        client_secret: client.clientSecret,
        device_code: authorization.deviceCode,
        grant_type: DEVICE_CODE_GRANT_TYPE,
      },
      signal,
    );
    const body = (await response.json()) as TokenResponse;

    if (response.ok) {
      return parseTokenResponse(body, now());
    }

    switch (body.error) {
      case 'authorization_pending':
        break;
      case 'slow_down':
        pollIntervalSeconds += SLOW_DOWN_EXTRA_SECONDS;
        break;
      case 'access_denied':
        throw new DeviceAuthorizationError('denied', i18n.t('auth.device.declined'));
      case 'expired_token':
        throw expiredCodeError();
      default:
        throw new DeviceAuthorizationError(
          'failed',
          i18n.t('auth.device.failed', {
            detail: body.error_description ?? body.error ?? response.status,
          }),
        );
    }
  }

  throw expiredCodeError();
}

/** Returns a new access token. Throws when the refresh token was revoked or expired. */
export async function refreshGoogleAccessToken(
  client: GoogleDeviceClient,
  refreshToken: string,
  now: () => number = Date.now,
): Promise<GoogleTokens> {
  const response = await postForm(TOKEN_ENDPOINT, {
    client_id: client.clientId,
    client_secret: client.clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  const body = (await response.json()) as TokenResponse;

  if (!response.ok) {
    throw new DeviceAuthorizationError(
      body.error === 'invalid_grant' ? 'expired' : 'failed',
      i18n.t('auth.device.renewFailed', { detail: body.error ?? response.status }),
    );
  }

  return parseTokenResponse(body, now());
}

/**
 * Revokes the app's grant, which also ends every access token issued from it, so the app
 * disappears from the person's Google account permissions. A token Google already considers
 * invalid counts as revoked.
 * https://developers.google.com/identity/protocols/oauth2/limited-input-device#tokenrevoke
 */
export async function revokeGoogleToken(token: string): Promise<void> {
  const response = await postForm(REVOKE_ENDPOINT, { token });

  if (response.ok) {
    return;
  }

  const body = (await readJsonBody(response)) as { error?: string };

  if (body.error !== 'invalid_token') {
    throw new DeviceAuthorizationError(
      'failed',
      i18n.t('auth.device.disconnectFailed', { detail: body.error ?? response.status }),
    );
  }
}

export async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleUserProfile> {
  const response = await monitoredFetch(USER_INFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new DeviceAuthorizationError(
      'failed',
      i18n.t('auth.device.profileFailed', { detail: response.status }),
    );
  }

  const body = (await response.json()) as {
    sub: string;
    name?: string;
    email: string;
    picture?: string;
  };

  return { id: body.sub, name: body.name ?? null, email: body.email, photoUrl: body.picture ?? null };
}

function parseTokenResponse(body: TokenResponse, receivedAt: number): GoogleTokens {
  if (!body.access_token) {
    throw new DeviceAuthorizationError('failed', i18n.t('auth.device.noAccessToken'));
  }

  return {
    accessToken: body.access_token,
    accessTokenExpiresAt: receivedAt + (body.expires_in ?? 3600) * 1000,
    refreshToken: body.refresh_token ?? null,
    grantedScopes: body.scope ? body.scope.split(' ') : [],
    idToken: body.id_token ?? null,
  };
}

function expiredCodeError(): DeviceAuthorizationError {
  return new DeviceAuthorizationError('expired', i18n.t('auth.device.codeExpired'));
}

async function readJsonBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function postForm(
  url: string,
  fields: Record<string, string>,
  signal?: AbortSignal,
): Promise<Response> {
  return monitoredFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: encodeFormFields(fields),
    signal,
  });
}

/** React Native's URLSearchParams is incomplete, so the form body is encoded by hand. */
function encodeFormFields(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join('&');
}

function waitUnlessAborted(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }

    const timer = setTimeout(() => {
      signal.removeEventListener('abort', handleAbort);
      resolve();
    }, milliseconds);

    function handleAbort() {
      clearTimeout(timer);
      reject(abortError());
    }

    signal.addEventListener('abort', handleAbort, { once: true });
  });
}

function abortError(): Error {
  const error = new Error(i18n.t('auth.device.cancelled'));
  error.name = 'AbortError';
  return error;
}
