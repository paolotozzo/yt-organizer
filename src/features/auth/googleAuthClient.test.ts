import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  getGoogleAccessToken,
  getGoogleIdentityTokens,
  restorePreviousGoogleSession,
} from './googleAuthClient';

const SIGN_IN_REQUIRED = 'SIGN_IN_REQUIRED';
const CACHED_USER = {
  user: { id: '1234', name: 'Ada', email: 'ada@example.com', photo: null },
  scopes: [],
};

const mockGoogleSignin = {
  hasPreviousSignIn: jest.fn(() => true),
  signInSilently: jest.fn<() => Promise<unknown>>(),
  getCurrentUser: jest.fn<() => unknown>(() => null),
  signOut: jest.fn(async () => {}),
  getTokens: jest.fn<() => Promise<{ idToken: string; accessToken: string }>>(),
};

jest.mock('@react-native-google-signin/google-signin', () => ({
  // A getter, because jest hoists this factory above the mock's definition.
  get GoogleSignin() {
    return mockGoogleSignin;
  },
  statusCodes: { SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED', SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED' },
  isErrorWithCode: (error: unknown) =>
    typeof error === 'object' && error !== null && 'code' in error,
  isSuccessResponse: (response: { type: string }) => response.type === 'success',
}));

jest.mock('@/config/googleOAuthConfig', () => ({
  googleOAuthConfig: { webClientId: 'web-client', iosClientId: 'ios-client' },
}));

function codedError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGoogleSignin.hasPreviousSignIn.mockReturnValue(true);
  mockGoogleSignin.getCurrentUser.mockReturnValue(null);
});

describe('restorePreviousGoogleSession', () => {
  it('signs out when nobody signed in before', async () => {
    mockGoogleSignin.hasPreviousSignIn.mockReturnValue(false);

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'signedOut' });
  });

  it('reports revoked access when Google says sign-in is required', async () => {
    mockGoogleSignin.signInSilently.mockRejectedValue(codedError(SIGN_IN_REQUIRED));
    mockGoogleSignin.getCurrentUser.mockReturnValue(CACHED_USER);

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'accessRevoked' });
  });

  it('stays signed in with the cached profile when Google is unreachable', async () => {
    mockGoogleSignin.signInSilently.mockRejectedValue(codedError('NETWORK_ERROR'));
    mockGoogleSignin.getCurrentUser.mockReturnValue(CACHED_USER);

    await expect(restorePreviousGoogleSession()).resolves.toMatchObject({
      status: 'signedIn',
      session: { user: { id: '1234', email: 'ada@example.com' } },
    });
    expect(mockGoogleSignin.signOut).not.toHaveBeenCalled();
  });

  it('signs out when Google is unreachable and no profile is cached', async () => {
    mockGoogleSignin.signInSilently.mockRejectedValue(codedError('NETWORK_ERROR'));

    await expect(restorePreviousGoogleSession()).resolves.toEqual({ status: 'signedOut' });
  });
});

describe('Google tokens', () => {
  it('shares one native request between the YouTube calls and the Firebase sign-in', async () => {
    let finish: (tokens: { idToken: string; accessToken: string }) => void = () => {};
    mockGoogleSignin.getTokens.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    const accessToken = getGoogleAccessToken();
    const identityTokens = getGoogleIdentityTokens();
    finish({ idToken: 'id', accessToken: 'access' });

    await expect(accessToken).resolves.toBe('access');
    await expect(identityTokens).resolves.toEqual({ idToken: 'id', accessToken: 'access' });
    expect(mockGoogleSignin.getTokens).toHaveBeenCalledTimes(1);
  });

  it('asks again once the previous request has settled', async () => {
    mockGoogleSignin.getTokens.mockResolvedValue({ idToken: 'id', accessToken: 'access' });

    await getGoogleAccessToken();
    await getGoogleIdentityTokens();

    expect(mockGoogleSignin.getTokens).toHaveBeenCalledTimes(2);
  });
});
