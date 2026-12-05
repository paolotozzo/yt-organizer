import { beforeEach, describe, expect, it, jest } from '@jest/globals';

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

describe('restorePreviousGoogleSession', () => {
  it('reports revoked access and forgets the tokens when Google answers invalid_grant', async () => {
    fetchMock.mockResolvedValueOnce(revokedGrantResponse());

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'accessRevoked' });
    expect(mockSecureStore.has(REFRESH_TOKEN_KEY)).toBe(false);
  });

  it('only signs out, keeping the tokens, when Google is unreachable', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'signedOut' });
    expect(mockSecureStore.get(REFRESH_TOKEN_KEY)).toBe('refresh-token');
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
