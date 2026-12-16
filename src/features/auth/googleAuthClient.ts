import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
  type User as GoogleUser,
} from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { googleOAuthConfig } from '@/config/googleOAuthConfig';

import type {
  AuthSession,
  GoogleIdentityTokens,
  RestoredSessionResult,
  SignInOptions,
} from './authSession';
import { calculateScopeCoverage } from './scopeCoverage';
import { YOUTUBE_SCOPES, YOUTUBE_SCOPE_URLS } from './youtubeScopes';

export type GoogleSignInResult =
  | { status: 'signedIn'; session: AuthSession }
  | { status: 'cancelled' };

/** An error whose message is safe to show to the user as is. */
export class GoogleAuthError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'GoogleAuthError';
  }
}

let isGoogleSignInConfigured = false;

/** Must run before any other Google Sign-In call. Safe to call more than once. */
export function configureGoogleSignIn(): void {
  if (isGoogleSignInConfigured) {
    return;
  }

  GoogleSignin.configure({
    webClientId: googleOAuthConfig.webClientId,
    iosClientId: googleOAuthConfig.iosClientId,
    scopes: [...YOUTUBE_SCOPE_URLS],
  });
  isGoogleSignInConfigured = true;
}

/** The native sign-in sheet shows no code and can't be cancelled from the app, so the options are unused. */
export async function signInWithGoogle(_options?: SignInOptions): Promise<GoogleSignInResult> {
  try {
    await ensurePlayServicesAvailable();
    const response = await GoogleSignin.signIn();

    if (!isSuccessResponse(response)) {
      return { status: 'cancelled' };
    }

    return { status: 'signedIn', session: buildAuthSession(response.data) };
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
      return { status: 'cancelled' };
    }

    throw toGoogleAuthError(error);
  }
}

/** Restores the session of a user who signed in on a previous launch, without any UI. */
export async function restorePreviousGoogleSession(): Promise<RestoredSessionResult> {
  if (!GoogleSignin.hasPreviousSignIn()) {
    return { status: 'signedOut' };
  }

  try {
    const response = await GoogleSignin.signInSilently();
    return response.type === 'success'
      ? { status: 'signedIn', session: buildAuthSession(response.data) }
      : { status: 'signedOut' };
  } catch (error) {
    if (isSignInRequiredError(error)) {
      await signOutQuietly();
      return { status: 'accessRevoked' };
    }

    return restoreCachedSession(error);
  }
}

/**
 * Silent sign-in also fails without a network (airplane mode, a tunnel, flaky Wi-Fi). Google
 * didn't say the grant is gone, so the person stays signed in with the profile cached on the
 * device and sees cached data; tokens are renewed once the network is back.
 */
function restoreCachedSession(error: unknown): RestoredSessionResult {
  const cachedUser = GoogleSignin.getCurrentUser();

  if (!cachedUser) {
    console.warn('Could not restore the previous Google session', error);
    return { status: 'signedOut' };
  }

  console.warn('Restored the Google session from the device while Google was unreachable', error);
  return { status: 'signedIn', session: buildAuthSession(cachedUser) };
}

export async function signOutOfGoogle(): Promise<void> {
  await GoogleSignin.signOut();
}

/**
 * Revokes the app's access to the Google account, then signs out. Throws, keeping the person
 * signed in, when Google can't be reached, so access is never left granted unknowingly.
 */
export async function disconnectGoogleAccount(): Promise<void> {
  try {
    await GoogleSignin.revokeAccess();
  } catch (error) {
    throw new GoogleAuthError("Couldn't reach Google. Check your connection and try again.", {
      cause: error,
    });
  }

  await signOutQuietly();
}

/**
 * Called after YouTube rejected an access token. Drops the token from the native cache and
 * signs in silently again: Google then answers "sign in required" only when the grant was
 * revoked, rather than the token having lapsed. True means revoked.
 */
export async function confirmGoogleAccessRevoked(rejectedAccessToken: string): Promise<boolean> {
  try {
    await GoogleSignin.clearCachedAccessToken(rejectedAccessToken);
  } catch (error) {
    console.warn('Could not clear the rejected access token', error);
  }

  return checkGoogleAccessRevoked();
}

/**
 * Renews the session with Google, e.g. when the network comes back after a launch offline.
 * True only when Google answered that the grant was revoked; an unreachable Google is false.
 */
export async function checkGoogleAccessRevoked(): Promise<boolean> {
  try {
    await GoogleSignin.signInSilently();
    return false;
  } catch (error) {
    if (!isSignInRequiredError(error)) {
      return false;
    }

    await signOutQuietly();
    return true;
  }
}

/** The token request in progress, shared by every caller until it settles. */
let pendingTokens: Promise<GoogleIdentityTokens> | null = null;

/**
 * The native SDK caches the tokens and refreshes them when they expire. It also rejects a second
 * getTokens call while one is running, so callers that ask at the same time (e.g. a screen
 * loading several resources while cloud sync signs in) share one request.
 */
function getSharedTokens(): Promise<GoogleIdentityTokens> {
  pendingTokens ??= GoogleSignin.getTokens()
    .then(({ idToken, accessToken }) => ({ idToken, accessToken }))
    .finally(() => {
      pendingTokens = null;
    });

  return pendingTokens;
}

/** Returns a fresh access token for calling the YouTube APIs. */
export async function getGoogleAccessToken(): Promise<string> {
  const { accessToken } = await getSharedTokens();
  return accessToken;
}

/** The signed-in person's Google tokens, renewed when needed, e.g. to sign in to Firebase. */
export function getGoogleIdentityTokens(): Promise<GoogleIdentityTokens> {
  return getSharedTokens();
}

function isSignInRequiredError(error: unknown): boolean {
  return isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_REQUIRED;
}

/** Revocation already ended the session at Google, so a failed local sign-out changes nothing. */
async function signOutQuietly(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch (error) {
    console.warn('Could not clear the Google session on the device', error);
  }
}

async function ensurePlayServicesAvailable(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
}

function buildAuthSession(googleUser: GoogleUser): AuthSession {
  const { user, scopes } = googleUser;

  return {
    user: {
      id: user.id,
      displayName: user.name ?? user.email,
      email: user.email,
      photoUrl: user.photo,
    },
    scopeCoverage: calculateScopeCoverage(YOUTUBE_SCOPES, scopes),
  };
}

function toGoogleAuthError(error: unknown): GoogleAuthError {
  if (!isErrorWithCode(error)) {
    return new GoogleAuthError('Something went wrong while signing in. Please try again.', {
      cause: error,
    });
  }

  switch (error.code) {
    case statusCodes.IN_PROGRESS:
      return new GoogleAuthError('A sign-in is already in progress.', { cause: error });
    case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
      return new GoogleAuthError(
        'Google Play Services is missing or out of date on this device.',
        { cause: error },
      );
    default:
      return new GoogleAuthError(`Google sign-in failed (${error.code}). Please try again.`, {
        cause: error,
      });
  }
}
