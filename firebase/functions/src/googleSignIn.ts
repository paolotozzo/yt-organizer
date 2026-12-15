import { createRemoteJWKSet, jwtVerify } from 'jose';

/**
 * Verifies the Google tokens the app sends to sign in to Firebase. The app signs in with these
 * rather than Firebase's own Google provider, so that Google's Cross-Account Protection events
 * come to `securityEvents` (Firebase keeps them for itself while its Google provider is on).
 */

const GOOGLE_CERTIFICATES_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const GOOGLE_TOKEN_INFO_URL = 'https://oauth2.googleapis.com/tokeninfo';

/** Every OAuth client of the Cloud project ty-organizer starts with its project number. */
export const OWN_CLIENT_ID_PATTERN = /^1036670238058-[a-z0-9]+\.apps\.googleusercontent\.com$/;

const googleCertificates = createRemoteJWKSet(new URL(GOOGLE_CERTIFICATES_URL));

export class InvalidGoogleTokenError extends Error {}

export type GoogleTokens = {
  idToken?: unknown;
  accessToken?: unknown;
};

/**
 * The Google user id (`sub`) the tokens belong to, when they were issued to one of our clients.
 * The ID token is checked first; the TV's sign-in doesn't always have one, and a phone's can be
 * an hour old, so a valid access token is accepted too. Throws `InvalidGoogleTokenError` when
 * neither proves who the person is.
 */
export async function readGoogleUserId(tokens: GoogleTokens): Promise<string> {
  if (typeof tokens.idToken === 'string' && tokens.idToken) {
    try {
      return await readGoogleUserIdFromIdToken(tokens.idToken);
    } catch (error) {
      if (typeof tokens.accessToken !== 'string' || !tokens.accessToken) {
        throw new InvalidGoogleTokenError('Invalid ID token', { cause: error });
      }
    }
  }

  if (typeof tokens.accessToken === 'string' && tokens.accessToken) {
    return readGoogleUserIdFromAccessToken(tokens.accessToken);
  }

  throw new InvalidGoogleTokenError('No Google token');
}

async function readGoogleUserIdFromIdToken(idToken: string): Promise<string> {
  const { payload } = await jwtVerify(idToken, googleCertificates, {
    issuer: GOOGLE_ISSUERS,
    algorithms: ['RS256'],
  });

  if (typeof payload.aud !== 'string' || !OWN_CLIENT_ID_PATTERN.test(payload.aud)) {
    throw new InvalidGoogleTokenError(`ID token for another client: ${String(payload.aud)}`);
  }

  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new InvalidGoogleTokenError('ID token without a user');
  }

  return payload.sub;
}

type AccessTokenInfo = { azp?: string; aud?: string; sub?: string };

/** Google's token info endpoint vouches for the access token: who it is for and whose it is. */
async function readGoogleUserIdFromAccessToken(accessToken: string): Promise<string> {
  const response = await fetch(GOOGLE_TOKEN_INFO_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ access_token: accessToken }),
  });

  if (response.status === 400) {
    throw new InvalidGoogleTokenError('Invalid or expired access token');
  }

  if (!response.ok) {
    throw new Error(`Token info request failed: ${response.status}`);
  }

  const info = (await response.json()) as AccessTokenInfo;
  const clientId = info.azp ?? info.aud;

  if (!clientId || !OWN_CLIENT_ID_PATTERN.test(clientId)) {
    throw new InvalidGoogleTokenError(`Access token for another client: ${String(clientId)}`);
  }

  if (!info.sub) {
    throw new InvalidGoogleTokenError('Access token without a user; the openid scope is missing');
  }

  return info.sub;
}

/**
 * The Firebase user of a Google account. The app derives it the same way (see
 * src/features/sync/firebaseSession.ts), so it knows which user a device is signed in as.
 */
export function firebaseUserIdOfGoogleAccount(googleUserId: string): string {
  return `google-${googleUserId}`;
}
