import * as SecureStore from 'expo-secure-store';

import { readGoogleTvOAuthClient } from '@/config/googleTvOAuthConfig';

import {
  GoogleAccessRevokedError,
  type AuthSession,
  type GoogleIdentityTokens,
  type RestoredSessionResult,
  type SignInOptions,
} from './authSession';
import { calculateScopeCoverage } from './scopeCoverage';
import {
  DeviceAuthorizationError,
  fetchGoogleUserProfile,
  refreshGoogleAccessToken,
  requestDeviceAuthorization,
  revokeGoogleToken,
  waitForDeviceApproval,
  type GoogleDeviceClient,
  type GoogleTokens,
  type GoogleUserProfile,
} from './tv/googleDeviceAuthorization';
import { TV_SIGN_IN_SCOPE_URLS, TV_YOUTUBE_SCOPES } from './youtubeScopes';

/**
 * The Google TV version of `googleAuthClient.ts`, with the same exports. Google Sign-In's native
 * sheet doesn't work on TVs, so this signs in with Google's device flow: the TV shows a code that
 * the person enters on their phone. The refresh token is kept in the Android Keystore-backed
 * secure store, and access tokens are refreshed from it.
 */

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

const REFRESH_TOKEN_STORAGE_KEY = 'googleTvRefreshToken';
const GRANTED_SCOPES_STORAGE_KEY = 'googleTvGrantedScopes';
/** The signed-in profile, so a launch without network can still open the account. */
const USER_PROFILE_STORAGE_KEY = 'googleTvUserProfile';

/** Access tokens are renewed this long before they expire, so a request never races the expiry. */
const ACCESS_TOKEN_RENEWAL_MARGIN_MILLISECONDS = 60_000;

let cachedTokens: GoogleTokens | null = null;
let deviceClient: GoogleDeviceClient | null = null;

/** Kept for parity with the phone client; the TV client reads its configuration lazily. */
export function configureGoogleSignIn(): void {}

export async function signInWithGoogle(options?: SignInOptions): Promise<GoogleSignInResult> {
  const signal = options?.signal ?? new AbortController().signal;

  try {
    const client = getDeviceClient();
    const authorization = await requestDeviceAuthorization(client, TV_SIGN_IN_SCOPE_URLS);
    options?.onDeviceCode(authorization);

    const tokens = await waitForDeviceApproval(client, authorization, signal);
    if (!tokens.refreshToken) {
      throw new GoogleAuthError('Google returned no refresh token. Please sign in again.');
    }

    await saveTokens(tokens.refreshToken, tokens.grantedScopes);
    cachedTokens = tokens;
    const profile = await fetchGoogleUserProfile(tokens.accessToken);
    await saveUserProfile(profile);

    return { status: 'signedIn', session: buildAuthSession(profile, tokens.grantedScopes) };
  } catch (error) {
    if (signal.aborted) {
      return { status: 'cancelled' };
    }

    throw toGoogleAuthError(error);
  }
}

/** Restores the session saved by a previous sign-in, without any UI. */
export async function restorePreviousGoogleSession(): Promise<RestoredSessionResult> {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_STORAGE_KEY);

  if (!refreshToken) {
    return { status: 'signedOut' };
  }

  try {
    const tokens = await refreshGoogleAccessToken(getDeviceClient(), refreshToken);
    cachedTokens = tokens;
    const profile = await fetchGoogleUserProfile(tokens.accessToken);
    await saveUserProfile(profile);
    const grantedScopes = await readGrantedScopes();

    return { status: 'signedIn', session: buildAuthSession(profile, grantedScopes) };
  } catch (error) {
    if (isRevokedGrantError(error)) {
      await clearTokens();
      return { status: 'accessRevoked' };
    }

    return restoreCachedSession(error);
  }
}

/**
 * Renewing the token also fails without a network. Google didn't say the grant is gone, so the
 * person stays signed in with the saved profile and sees cached data; the token is renewed on
 * the next request once the network is back.
 */
async function restoreCachedSession(error: unknown): Promise<RestoredSessionResult> {
  const savedProfile = await readUserProfile();

  if (!savedProfile) {
    console.warn('Could not restore the previous Google session', error);
    return { status: 'signedOut' };
  }

  console.warn('Restored the Google session from the device while Google was unreachable', error);
  return { status: 'signedIn', session: buildAuthSession(savedProfile, await readGrantedScopes()) };
}

export async function signOutOfGoogle(): Promise<void> {
  await clearTokens();
}

/**
 * Revokes the app's access to the Google account, then forgets the tokens. Throws, keeping the
 * person signed in, when Google can't be reached, so access is never left granted unknowingly.
 */
export async function disconnectGoogleAccount(): Promise<void> {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_STORAGE_KEY);

  if (refreshToken) {
    try {
      await revokeGoogleToken(refreshToken);
    } catch (error) {
      throw toDisconnectError(error);
    }
  }

  await clearTokens();
}

/**
 * Called after YouTube rejected an access token. Renews the token to learn whether Google
 * revoked the grant or the token had only lapsed; true means revoked.
 */
export function confirmGoogleAccessRevoked(_rejectedAccessToken: string): Promise<boolean> {
  return checkGoogleAccessRevoked();
}

/**
 * Renews the session with Google, e.g. when the network comes back after a launch offline.
 * True only when Google answered that the grant was revoked; an unreachable Google is false.
 */
export async function checkGoogleAccessRevoked(): Promise<boolean> {
  cachedTokens = null;

  try {
    await getGoogleAccessToken();
    return false;
  } catch (error) {
    return error instanceof GoogleAccessRevokedError;
  }
}

/** The token refresh in progress, shared by every caller until it settles. */
let pendingAccessToken: Promise<string> | null = null;

/** Returns a fresh access token for calling the YouTube APIs, refreshing it when needed. */
export function getGoogleAccessToken(): Promise<string> {
  if (
    cachedTokens &&
    cachedTokens.accessTokenExpiresAt - ACCESS_TOKEN_RENEWAL_MARGIN_MILLISECONDS > Date.now()
  ) {
    return Promise.resolve(cachedTokens.accessToken);
  }

  pendingAccessToken ??= renewAccessToken().finally(() => {
    pendingAccessToken = null;
  });

  return pendingAccessToken;
}

/**
 * The signed-in person's Google tokens, e.g. to sign in to Firebase. The ID token comes with the
 * latest sign-in or renewal, and is null when Google didn't send one.
 */
export async function getGoogleIdentityTokens(): Promise<GoogleIdentityTokens> {
  const accessToken = await getGoogleAccessToken();
  return { idToken: cachedTokens?.idToken ?? null, accessToken };
}

async function renewAccessToken(): Promise<string> {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_STORAGE_KEY);

  if (!refreshToken) {
    throw new GoogleAuthError('You are signed out. Please sign in again.');
  }

  try {
    cachedTokens = await refreshGoogleAccessToken(getDeviceClient(), refreshToken);
  } catch (error) {
    if (isRevokedGrantError(error)) {
      await clearTokens();
      throw new GoogleAccessRevokedError({ cause: error });
    }

    throw error;
  }

  return cachedTokens.accessToken;
}

/** Google answers invalid_grant when the refresh token was revoked or has expired. */
function isRevokedGrantError(error: unknown): boolean {
  return error instanceof DeviceAuthorizationError && error.reason === 'expired';
}

function getDeviceClient(): GoogleDeviceClient {
  deviceClient ??= readGoogleTvOAuthClient();
  return deviceClient;
}

async function saveTokens(refreshToken: string, grantedScopes: string[]): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_STORAGE_KEY, refreshToken);
  await SecureStore.setItemAsync(GRANTED_SCOPES_STORAGE_KEY, grantedScopes.join(' '));
}

async function readGrantedScopes(): Promise<string[]> {
  const grantedScopes = await SecureStore.getItemAsync(GRANTED_SCOPES_STORAGE_KEY);
  return grantedScopes ? grantedScopes.split(' ') : [];
}

async function saveUserProfile(profile: GoogleUserProfile): Promise<void> {
  await SecureStore.setItemAsync(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

async function readUserProfile(): Promise<GoogleUserProfile | null> {
  const serializedProfile = await SecureStore.getItemAsync(USER_PROFILE_STORAGE_KEY);

  try {
    const profile = serializedProfile ? (JSON.parse(serializedProfile) as GoogleUserProfile) : null;
    return profile?.id && profile.email ? profile : null;
  } catch {
    return null;
  }
}

async function clearTokens(): Promise<void> {
  cachedTokens = null;
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_STORAGE_KEY);
  await SecureStore.deleteItemAsync(GRANTED_SCOPES_STORAGE_KEY);
  await SecureStore.deleteItemAsync(USER_PROFILE_STORAGE_KEY);
}

function buildAuthSession(profile: GoogleUserProfile, grantedScopes: string[]): AuthSession {
  return {
    user: {
      id: profile.id,
      displayName: profile.name ?? profile.email,
      email: profile.email,
      photoUrl: profile.photoUrl,
    },
    scopeCoverage: calculateScopeCoverage(TV_YOUTUBE_SCOPES, grantedScopes),
  };
}

function toDisconnectError(error: unknown): GoogleAuthError {
  const reason =
    error instanceof DeviceAuthorizationError
      ? error.message
      : "Couldn't reach Google. Check your connection and try again.";

  return new GoogleAuthError(reason, { cause: error });
}

function toGoogleAuthError(error: unknown): GoogleAuthError {
  if (error instanceof GoogleAuthError) {
    return error;
  }

  if (error instanceof DeviceAuthorizationError) {
    return new GoogleAuthError(error.message, { cause: error });
  }

  return new GoogleAuthError('Something went wrong while signing in. Please try again.', {
    cause: error,
  });
}
