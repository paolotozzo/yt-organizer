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
