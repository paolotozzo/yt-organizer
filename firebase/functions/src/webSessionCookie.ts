import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * The web app's sign-in lasts through a cookie holding the Google refresh token, encrypted with
 * a server key (secret WEB_SESSION_KEY), so neither the page's scripts nor anyone reading the
 * cookie can use the token. Firebase Hosting passes only a cookie named `__session` on to
 * functions. It is sent only to the sign-in endpoints (Path), never read by scripts (HttpOnly),
 * and never sent by other sites' pages (SameSite=Strict).
 */
export const SESSION_COOKIE_NAME = '__session';
export const SESSION_COOKIE_PATH = '/api/web-session';
/** Renewed at every token refresh, so only half a year without any use signs the person out. */
const SESSION_COOKIE_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

const CIPHER = 'aes-256-gcm';
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
/** Bumped if the cookie's contents ever change, so old cookies read as signed out. */
const COOKIE_FORMAT_VERSION = 'v1';

/** What the cookie keeps between visits. */
export type WebSession = {
  refreshToken: string;
};

/** The key is 32 random bytes, stored base64-encoded in the secret. */
export function readSessionKey(encodedKey: string): Buffer {
  const key = Buffer.from(encodedKey, 'base64');

  if (key.length !== 32) {
    throw new Error('WEB_SESSION_KEY must be 32 bytes, base64-encoded');
  }

  return key;
}

export function sealWebSession(session: WebSession, key: Buffer): string {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(CIPHER, key, nonce);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(session), 'utf8'), cipher.final()]);
  const sealed = Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64url');
  return `${COOKIE_FORMAT_VERSION}.${sealed}`;
}

/** The session in the cookie, or null when it is missing, altered or sealed with another key. */
export function openWebSession(cookieValue: string | undefined, key: Buffer): WebSession | null {
  const [version, sealed] = cookieValue?.split('.') ?? [];

  if (version !== COOKIE_FORMAT_VERSION || !sealed) {
    return null;
  }

  try {
    const bytes = Buffer.from(sealed, 'base64url');
    const decipher = createDecipheriv(CIPHER, key, bytes.subarray(0, NONCE_BYTES));
    decipher.setAuthTag(bytes.subarray(NONCE_BYTES, NONCE_BYTES + TAG_BYTES));
    const decrypted = Buffer.concat([
      decipher.update(bytes.subarray(NONCE_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8');
    const session = JSON.parse(decrypted) as Partial<WebSession>;
    return typeof session.refreshToken === 'string' ? { refreshToken: session.refreshToken } : null;
  } catch {
    return null;
  }
}

export function buildSessionCookie(cookieValue: string): string {
  return [
    `${SESSION_COOKIE_NAME}=${cookieValue}`,
    `Path=${SESSION_COOKIE_PATH}`,
    `Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}`,
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
  ].join('; ');
}

export function buildClearedSessionCookie(): string {
  return [
    `${SESSION_COOKIE_NAME}=`,
    `Path=${SESSION_COOKIE_PATH}`,
    'Max-Age=0',
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
  ].join('; ');
}

/** The value of the session cookie in a Cookie header, if any. */
export function readSessionCookie(cookieHeader: string | undefined): string | undefined {
  for (const part of cookieHeader?.split(';') ?? []) {
    const [name, ...valueParts] = part.trim().split('=');

    if (name === SESSION_COOKIE_NAME) {
      return valueParts.join('=');
    }
  }

  return undefined;
}
