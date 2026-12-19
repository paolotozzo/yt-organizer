import { googleOAuthConfig } from '@/config/googleOAuthConfig';

import {
  GoogleAccessRevokedError,
  type AuthSession,
  type GoogleIdentityTokens,
  type RestoredSessionResult,
  type SignInOptions,
} from './authSession';
import { calculateScopeCoverage } from './scopeCoverage';
import { loadGoogleIdentityServices, requestSignInCode } from './web/googleIdentityServices';
import {
  disconnectWebSession,
  endWebSession,
  exchangeSignInCode,
  renewWebTokens,
  WebSessionError,
  type WebTokens,
  type WebUserProfile,
} from './web/webSessionApi';
import { YOUTUBE_SCOPE_URLS, YOUTUBE_SCOPES } from './youtubeScopes';
import { i18n } from '@/i18n/i18n';

/**
 * The web version of `googleAuthClient.ts`, with the same exports. Google's sign-in popup gives
 * a one-time code, which VidBento's server swaps for tokens with the Web client's secret. The
 * server keeps the refresh token in a sealed cookie this page can't read, and hands out an access
 * token at every launch and every hour (see web/webSessionApi.ts).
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

/** The YouTube scopes, plus the profile that identifies the account and signs in to sync. */
const WEB_SIGN_IN_SCOPE_URLS: readonly string[] = [
  'openid',
  'email',
  'profile',
  ...YOUTUBE_SCOPE_URLS,
];

/** The signed-in profile and scopes, so a launch without network can still open the account. */
const SAVED_SESSION_STORAGE_KEY = 'vidbento.webSession';

/** Access tokens are renewed this long before they expire, so a request never races the expiry. */
const ACCESS_TOKEN_RENEWAL_MARGIN_MILLISECONDS = 60_000;

type CachedTokens = {
  accessToken: string;
  idToken: string | null;
  /** Epoch milliseconds. */
  expiresAt: number;
};

type SavedSession = {
  profile: WebUserProfile;
  grantedScopes: string[];
};

let cachedTokens: CachedTokens | null = null;

/** Loads Google's sign-in library early, so the popup can open straight from the click. */
export function configureGoogleSignIn(): void {
  loadGoogleIdentityServices().catch((error: unknown) => {
    console.warn('Could not load Google sign-in; it is loaded again at the next sign-in', error);
  });
}

/** The popup shows no device code and closes by itself, so the options are unused. */
export async function signInWithGoogle(_options?: SignInOptions): Promise<GoogleSignInResult> {
  // Opens the popup before the first await, while the browser still counts it as the click's.
  const codeRequest = requestSignInCode(googleOAuthConfig.webClientId, WEB_SIGN_IN_SCOPE_URLS);

  try {
    const codeResult = await codeRequest;

    switch (codeResult.status) {
      case 'cancelled':
        return { status: 'cancelled' };
      case 'popupBlocked':
        throw new GoogleAuthError(i18n.t('auth.errors.popupBlocked'));
      case 'failed':
        throw new GoogleAuthError(
          i18n.t('auth.errors.failedWithCode', { code: codeResult.reason }),
        );
      case 'code':
        return { status: 'signedIn', session: startSession(await exchangeSignInCode(codeResult.code)) };
    }
  } catch (error) {
    throw toGoogleAuthError(error);
  }
}

/** Restores the session of this browser's previous sign-in, without any UI. */
export async function restorePreviousGoogleSession(): Promise<RestoredSessionResult> {
  try {
    return { status: 'signedIn', session: startSession(await renewWebTokens()) };
  } catch (error) {
    if (isSessionEndedError(error, 'signed_out')) {
      clearSession();
      return { status: 'signedOut' };
    }

    if (isSessionEndedError(error, 'revoked')) {
      clearSession();
      return { status: 'accessRevoked' };
    }

    return restoreSavedSession(error);
  }
}

/**
 * Renewing the token also fails without a network. Google didn't say the grant is gone, so the
 * person stays signed in with the saved profile and sees cached data; the token is renewed on
 * the next request once the network is back.
 */
function restoreSavedSession(error: unknown): RestoredSessionResult {
  const savedSession = readSavedSession();

  if (!savedSession) {
    console.warn('Could not restore the previous Google session', error);
    return { status: 'signedOut' };
  }

  console.warn('Restored the Google session from this browser while it was offline', error);
  return {
    status: 'signedIn',
    session: buildAuthSession(savedSession.profile, savedSession.grantedScopes),
  };
}

export async function signOutOfGoogle(): Promise<void> {
  clearSession();
  await endWebSession();
}

/**
 * Revokes the app's access to the Google account, then ends the session. Throws, keeping the
 * person signed in, when Google can't be reached, so access is never left granted unknowingly.
 */
export async function disconnectGoogleAccount(): Promise<void> {
  try {
    await disconnectWebSession();
  } catch (error) {
    throw new GoogleAuthError(i18n.t('auth.errors.unreachable'), { cause: error });
  }

  clearSession();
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

/** The token renewal in progress, shared by every caller until it settles. */
let pendingAccessToken: Promise<string> | null = null;

/** Returns a fresh access token for calling the YouTube APIs, renewing it when needed. */
export function getGoogleAccessToken(): Promise<string> {
  if (cachedTokens && cachedTokens.expiresAt - ACCESS_TOKEN_RENEWAL_MARGIN_MILLISECONDS > Date.now()) {
    return Promise.resolve(cachedTokens.accessToken);
  }

  pendingAccessToken ??= renewAccessToken().finally(() => {
    pendingAccessToken = null;
  });

  return pendingAccessToken;
}

/** The signed-in person's Google tokens, e.g. to sign in to Firebase. */
export async function getGoogleIdentityTokens(): Promise<GoogleIdentityTokens> {
  const accessToken = await getGoogleAccessToken();
  return { idToken: cachedTokens?.idToken ?? null, accessToken };
}

async function renewAccessToken(): Promise<string> {
  try {
    startSession(await renewWebTokens());
  } catch (error) {
    if (isSessionEndedError(error, 'revoked')) {
      clearSession();
      throw new GoogleAccessRevokedError({ cause: error });
    }

    if (isSessionEndedError(error, 'signed_out')) {
      throw new GoogleAuthError(i18n.t('auth.errors.signedOut'), { cause: error });
    }

    throw error;
  }

  return cachedTokens?.accessToken ?? '';
}

function startSession(tokens: WebTokens): AuthSession {
  cachedTokens = {
    accessToken: tokens.accessToken,
    idToken: tokens.idToken,
    expiresAt: Date.now() + tokens.expiresInSeconds * 1000,
  };
  saveSession({ profile: tokens.profile, grantedScopes: tokens.grantedScopes });
  return buildAuthSession(tokens.profile, tokens.grantedScopes);
}

function isSessionEndedError(error: unknown, code: 'signed_out' | 'revoked'): boolean {
  return error instanceof WebSessionError && error.code === code;
}

function saveSession(session: SavedSession): void {
  try {
    window.localStorage.setItem(SAVED_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch (error) {
    console.warn('Could not save the session on this browser', error);
  }
}

function readSavedSession(): SavedSession | null {
  try {
    const savedSession = window.localStorage.getItem(SAVED_SESSION_STORAGE_KEY);
    const session = savedSession ? (JSON.parse(savedSession) as SavedSession) : null;
    return session?.profile?.id && session.profile.email ? session : null;
  } catch {
    return null;
  }
}

function clearSession(): void {
  cachedTokens = null;

  try {
    window.localStorage.removeItem(SAVED_SESSION_STORAGE_KEY);
  } catch (error) {
    console.warn('Could not clear the session on this browser', error);
  }
}

function buildAuthSession(profile: WebUserProfile, grantedScopes: string[]): AuthSession {
  return {
    user: {
      id: profile.id,
      displayName: profile.name ?? profile.email,
      email: profile.email,
      photoUrl: profile.photoUrl,
    },
    scopeCoverage: calculateScopeCoverage(YOUTUBE_SCOPES, grantedScopes),
  };
}

function toGoogleAuthError(error: unknown): GoogleAuthError {
  if (error instanceof GoogleAuthError) {
    return error;
  }

  if (error instanceof WebSessionError) {
    const messageKey =
      error.code === 'unreachable' || error.code === 'google_unavailable'
        ? 'auth.errors.unreachable'
        : 'auth.errors.generic';
    return new GoogleAuthError(i18n.t(messageKey), { cause: error });
  }

  return new GoogleAuthError(i18n.t('auth.errors.generic'), { cause: error });
}
