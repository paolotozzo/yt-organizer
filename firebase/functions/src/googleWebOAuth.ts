/**
 * Google's OAuth token endpoint, for the web app's sign-in. The web app gets a one-time code from
 * Google's sign-in popup and this server swaps it for tokens with the Web client's secret, which
 * must never reach a browser. The refresh token stays on the server side (in the sealed cookie,
 * see webSessionCookie.ts); the browser only ever holds short-lived access tokens.
 */

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
/** The redirect URI of Google's popup code flow (Google Identity Services, ux_mode "popup"). */
const POPUP_REDIRECT_URI = 'postmessage';

export type WebOAuthClient = {
  clientId: string;
  clientSecret: string;
};

export type GoogleProfile = {
  id: string;
  email: string;
  name: string | null;
  photoUrl: string | null;
};

/** What the web app receives after a sign-in or a token refresh. */
export type WebTokens = {
  accessToken: string;
  expiresInSeconds: number;
  idToken: string | null;
  grantedScopes: string[];
  profile: GoogleProfile;
};

type GoogleTokenResponse = {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
  error?: string;
};

/**
 * Google answered that the grant is gone: the code was already used or expired, or the person
 * removed VidBento's access (or the refresh token expired).
 */
export class InvalidGrantError extends Error {}

/** Google couldn't be reached, or answered in a way that says nothing about the grant. */
export class GoogleUnavailableError extends Error {}

export async function exchangeSignInCode(
  client: WebOAuthClient,
  code: string,
): Promise<{ tokens: WebTokens; refreshToken: string }> {
  const response = await requestTokens({
    grant_type: 'authorization_code',
    code,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    redirect_uri: POPUP_REDIRECT_URI,
  });

  if (!response.refresh_token) {
    throw new InvalidGrantError('Google sent no refresh token');
  }

  return { tokens: toWebTokens(response), refreshToken: response.refresh_token };
}

export async function refreshWebTokens(
  client: WebOAuthClient,
  refreshToken: string,
): Promise<WebTokens> {
  const response = await requestTokens({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: client.clientId,
    client_secret: client.clientSecret,
  });
  return toWebTokens(response);
}

/** Removes VidBento's access from the Google account. An already revoked token is fine. */
export async function revokeGoogleToken(token: string): Promise<void> {
  let response: Response;

  try {
    response = await fetch(GOOGLE_REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
    });
  } catch (error) {
    throw new GoogleUnavailableError('Google could not be reached', { cause: error });
  }

  if (!response.ok && response.status !== 400) {
    throw new GoogleUnavailableError(`Revocation failed: ${response.status}`);
  }
}

async function requestTokens(parameters: Record<string, string>): Promise<GoogleTokenResponse> {
  let response: Response;

  try {
    response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(parameters),
    });
  } catch (error) {
    throw new GoogleUnavailableError('Google could not be reached', { cause: error });
  }

  const body = (await response.json().catch(() => ({}))) as GoogleTokenResponse;

  if (body.error === 'invalid_grant') {
    throw new InvalidGrantError('Google rejected the grant');
  }

  if (!response.ok || !body.access_token) {
    throw new GoogleUnavailableError(`Token request failed: ${response.status} ${body.error ?? ''}`);
  }

  return body;
}

function toWebTokens(response: GoogleTokenResponse): WebTokens {
  if (!response.id_token) {
    throw new GoogleUnavailableError('Google sent no ID token; the openid scope is missing');
  }

  return {
    accessToken: response.access_token ?? '',
    expiresInSeconds: response.expires_in ?? 3600,
    idToken: response.id_token,
    grantedScopes: (response.scope ?? '').split(' ').filter(Boolean),
    profile: readProfile(response.id_token),
  };
}

type IdTokenClaims = { sub?: string; email?: string; name?: string; picture?: string };

/**
 * The person's profile from the ID token. It came straight from Google's token endpoint over
 * TLS in answer to this server's own request, so its signature needs no check here.
 */
export function readProfile(idToken: string): GoogleProfile {
  const payload = idToken.split('.')[1] ?? '';
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as IdTokenClaims;

  if (!claims.sub || !claims.email) {
    throw new GoogleUnavailableError('ID token without a user');
  }

  return {
    id: claims.sub,
    email: claims.email,
    name: claims.name ?? null,
    photoUrl: claims.picture ?? null,
  };
}
