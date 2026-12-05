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

/** What a launch finds: a session to restore, none, or one whose access Google revoked. */
export type RestoredSessionResult =
  | { status: 'signedIn'; session: AuthSession }
  | { status: 'signedOut' }
  | { status: 'accessRevoked' };

/**
 * Google no longer accepts the app's grant, e.g. because the person removed it on their
 * Google account's security page. The account's data on the device must then be erased.
 */
export class GoogleAccessRevokedError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('Channel Desk no longer has access to your Google account. Please sign in again.', options);
    this.name = 'GoogleAccessRevokedError';
  }
}
