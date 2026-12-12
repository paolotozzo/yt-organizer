import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { connectivityMonitor } from '@/features/network/connectivityMonitor';

import { GoogleAccessRevokedError } from './authSession';
import {
  confirmGoogleAccessRevoked,
  disconnectGoogleAccount,
  getGoogleAccessToken,
  GoogleAuthError,
  restorePreviousGoogleSession,
} from './googleAuthClient.tv';

const mockSecureStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSecureStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockSecureStore.delete(key);
  },
}));

jest.mock('@/config/googleTvOAuthConfig', () => ({
  readGoogleTvOAuthClient: () => ({ clientId: 'tv-client', clientSecret: 'tv-secret' }),
}));

const REFRESH_TOKEN_KEY = 'googleTvRefreshToken';
const USER_PROFILE_KEY = 'googleTvUserProfile';
const SAVED_PROFILE = { id: '1234', name: 'Ada', email: 'ada@example.com', photoUrl: null };
const fetchMock = jest.fn<typeof fetch>();

function jsonResponse(status: number, body: object): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

const revokedGrantResponse = () => jsonResponse(400, { error: 'invalid_grant' });

beforeEach(() => {
  mockSecureStore.clear();
  mockSecureStore.set(REFRESH_TOKEN_KEY, 'refresh-token');
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

// Failed requests start a timer in the app's connectivity monitor.
afterEach(() => connectivityMonitor.startAfresh());

describe('restorePreviousGoogleSession', () => {
  it('reports revoked access and forgets the tokens when Google answers invalid_grant', async () => {
    fetchMock.mockResolvedValueOnce(revokedGrantResponse());

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'accessRevoked' });
    expect(mockSecureStore.has(REFRESH_TOKEN_KEY)).toBe(false);
  });

  it('stays signed in with the saved profile, keeping the tokens, when Google is unreachable', async () => {
    mockSecureStore.set(USER_PROFILE_KEY, JSON.stringify(SAVED_PROFILE));
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await expect(restorePreviousGoogleSession()).resolves.toMatchObject({
      status: 'signedIn',
      session: { user: { id: SAVED_PROFILE.id, email: SAVED_PROFILE.email } },
    });
    expect(mockSecureStore.get(REFRESH_TOKEN_KEY)).toBe('refresh-token');
  });

  it('only signs out, keeping the tokens, when Google is unreachable and no profile was saved', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'signedOut' });
    expect(mockSecureStore.get(REFRESH_TOKEN_KEY)).toBe('refresh-token');
  });

  it('signs out without asking Google when there is no session to restore', async () => {
    mockSecureStore.clear();

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'signedOut' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('getGoogleAccessToken', () => {
  it('throws GoogleAccessRevokedError and forgets the tokens on invalid_grant', async () => {
    fetchMock.mockResolvedValueOnce(revokedGrantResponse());

    await expect(getGoogleAccessToken()).rejects.toBeInstanceOf(GoogleAccessRevokedError);
    expect(mockSecureStore.has(REFRESH_TOKEN_KEY)).toBe(false);
  });
});

describe('confirmGoogleAccessRevoked', () => {
  it('is true when renewing the rejected token shows the grant was revoked', async () => {
    fetchMock.mockResolvedValueOnce(revokedGrantResponse());

    await expect(confirmGoogleAccessRevoked('rejected-token')).resolves.toBe(true);
  });

  it('is false when a new token is issued, as the old one had only lapsed', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { access_token: 'new-token', expires_in: 3600 }),
    );

    await expect(confirmGoogleAccessRevoked('rejected-token')).resolves.toBe(false);
  });
});

describe('disconnectGoogleAccount', () => {
  it('revokes the refresh token at Google, then forgets it', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));

    await disconnectGoogleAccount();

    expect(fetchMock).toHaveBeenCalledWith(
      'https://oauth2.googleapis.com/revoke',
      expect.objectContaining({ body: 'token=refresh-token' }),
    );
    expect(mockSecureStore.has(REFRESH_TOKEN_KEY)).toBe(false);
  });

  it('keeps the person signed in when Google is unreachable', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(disconnectGoogleAccount()).rejects.toBeInstanceOf(GoogleAuthError);
    expect(mockSecureStore.get(REFRESH_TOKEN_KEY)).toBe('refresh-token');
  });
});
