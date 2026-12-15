import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

/**
 * Google's Cross-Account Protection (RISC) security event tokens: how to verify them and what
 * they say. See https://developers.google.com/identity/risc/.
 */

const RISC_CONFIGURATION_URL = 'https://accounts.google.com/.well-known/risc-configuration';

/** Every OAuth client of the Cloud project ty-organizer starts with its project number. */
const OWN_CLIENT_ID_PATTERN = /^1036670238058-[a-z0-9]+\.apps\.googleusercontent\.com$/;

export const SECURITY_EVENT_TYPES = {
  /** Every token of the account for this app was revoked: its access ended. */
  tokensRevoked: 'https://schemas.openid.net/secevent/oauth/event-type/tokens-revoked',
  tokenRevoked: 'https://schemas.openid.net/secevent/oauth/event-type/token-revoked',
  sessionsRevoked: 'https://schemas.openid.net/secevent/risc/event-type/sessions-revoked',
  accountDisabled: 'https://schemas.openid.net/secevent/risc/event-type/account-disabled',
  accountEnabled: 'https://schemas.openid.net/secevent/risc/event-type/account-enabled',
  credentialChangeRequired:
    'https://schemas.openid.net/secevent/risc/event-type/account-credential-change-required',
  verification: 'https://schemas.openid.net/secevent/risc/event-type/verification',
} as const;

export type SecurityEvent = {
  type: string;
  /** The Google account the event is about, when it names one. */
  googleUserId: string | null;
};

type RiscConfiguration = { issuer: string; jwks_uri: string };

let verifierPromise: Promise<{
  issuer: string;
  keys: ReturnType<typeof createRemoteJWKSet>;
}> | null = null;

function getVerifier() {
  verifierPromise ??= fetch(RISC_CONFIGURATION_URL)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`RISC configuration request failed: ${response.status}`);
      }
      return response.json() as Promise<RiscConfiguration>;
    })
    .then((configuration) => ({
      issuer: configuration.issuer,
      keys: createRemoteJWKSet(new URL(configuration.jwks_uri)),
    }))
    .catch((error: unknown) => {
      verifierPromise = null;
      throw error;
    });
  return verifierPromise;
}

/**
 * Verifies a security event token (signature, issuer, one of our client ids; never its age, as
 * the events are records) and lists its events. Throws when the token isn't valid.
 */
export async function readSecurityEventToken(token: string): Promise<SecurityEvent[]> {
  const { issuer, keys } = await getVerifier();
  const { payload } = await jwtVerify(token, keys, { issuer, algorithms: ['RS256'] });

  if (!hasOwnAudience(payload)) {
    throw new Error(`Security event for another client: ${String(payload.aud)}`);
  }

  const events =
    typeof payload.events === 'object' && payload.events !== null
      ? (payload.events as Record<string, { subject?: { sub?: unknown } }>)
      : {};

  return Object.entries(events).map(([type, event]) => ({
    type,
    googleUserId: typeof event?.subject?.sub === 'string' ? event.subject.sub : null,
  }));
}

function hasOwnAudience(payload: JWTPayload): boolean {
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  return audiences.some(
    (audience) => typeof audience === 'string' && OWN_CLIENT_ID_PATTERN.test(audience),
  );
}
