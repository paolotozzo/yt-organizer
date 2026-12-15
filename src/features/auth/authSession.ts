import type { ScopeCoverage } from './scopeCoverage';

export type AuthenticatedUser = {
  id: string;
  displayName: string;
  email: string;
  photoUrl: string | null;
};

export type AuthSession = {
  user: AuthenticatedUser;
  scopeCoverage: ScopeCoverage;
};

/**
 * The Google tokens that prove who the person is to other Google services, such as Firebase.
 * The ID token can be missing (Google's TV sign-in doesn't promise one); the access token is enough
 * on its own when it was granted the openid, email and profile scopes.
 */
export type GoogleIdentityTokens = {
  idToken: string | null;
  accessToken: string;
};

/** The code the TV shows while it waits for the person to approve the sign-in on their phone. */
export type DeviceCodePrompt = {
  userCode: string;
  verificationUrl: string;
  /** Epoch milliseconds. */
  expiresAt: number;
};

export type SignInOptions = {
  /** Called by the TV sign-in (Google's device flow) with the code to show. Phones never call it. */
  onDeviceCode: (prompt: DeviceCodePrompt) => void;
  /** Aborting it cancels a sign-in that is waiting for approval, where the platform allows it. */
  signal: AbortSignal;
};

/**
 * What a launch finds: a session to restore, none, or one Google no longer accepts (expired or
 * revoked).
 */
export type RestoredSessionResult =
  | { status: 'signedIn'; session: AuthSession }
  | { status: 'signedOut' }
  | { status: 'accessRevoked' };

/**
 * Google no longer accepts the app's grant: the person removed it on their Google account's
 * security page, or it expired (Google can't say which). The account is signed out, and its data
 * erased if it doesn't sign in again within the grace period (see endedAccessErasure).
 */
export class GoogleAccessRevokedError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('VidBento no longer has access to your Google account. Please sign in again.', options);
    this.name = 'GoogleAccessRevokedError';
  }
}
