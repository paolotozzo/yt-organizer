import { buildVidbentoApiUrl } from '@/config/vidbentoApi';

/**
 * The web app's sign-in endpoints on VidBento's server (firebase/functions/src/webSession.ts).
 * The server keeps the refresh token in a sealed, HttpOnly cookie that this page can't read; the
 * page only ever holds an access token, which lasts an hour.
 */

export type WebUserProfile = {
  id: string;
  email: string;
  name: string | null;
  photoUrl: string | null;
};

export type WebTokens = {
  accessToken: string;
  expiresInSeconds: number;
  idToken: string | null;
  grantedScopes: string[];
  profile: WebUserProfile;
};

/** Why the server refused: no session on this browser, or Google no longer accepts the grant. */
export type WebSessionErrorCode = 'signed_out' | 'revoked' | 'google_unavailable' | 'bad_request';

export class WebSessionError extends Error {
  constructor(readonly code: WebSessionErrorCode | 'unreachable') {
    super(`Web session request failed: ${code}`);
    this.name = 'WebSessionError';
  }
}

/** Swaps the code from Google's sign-in popup for tokens, and starts the session cookie. */
export function exchangeSignInCode(code: string): Promise<WebTokens> {
  return postToWebSession('sign-in', { code }) as Promise<WebTokens>;
}

/** A fresh access token for the browser's session. */
export function renewWebTokens(): Promise<WebTokens> {
  return postToWebSession('token') as Promise<WebTokens>;
}

/** Ends the session on this browser; VidBento keeps its access to the Google account. */
export async function endWebSession(): Promise<void> {
  await postToWebSession('sign-out');
}

/** Removes VidBento's access from the Google account and ends the session. */
export async function disconnectWebSession(): Promise<void> {
  await postToWebSession('disconnect');
}

async function postToWebSession(action: string, body: object = {}): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(buildVidbentoApiUrl(`/web-session/${action}`), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-VidBento-Client': 'web' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new WebSessionError('unreachable');
  }

  if (response.status === 204) {
    return null;
  }

  const answer = (await response.json().catch(() => null)) as { error?: string } | null;

  if (!response.ok) {
    throw new WebSessionError(readErrorCode(answer?.error));
  }

  return answer;
}

function readErrorCode(error: string | undefined): WebSessionErrorCode {
  switch (error) {
    case 'signed_out':
    case 'revoked':
    case 'google_unavailable':
      return error;
    default:
      return 'bad_request';
  }
}
