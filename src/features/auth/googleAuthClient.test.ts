import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { restorePreviousGoogleSession } from './googleAuthClient';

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
