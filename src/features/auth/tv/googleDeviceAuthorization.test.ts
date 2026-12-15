import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  DeviceAuthorizationError,
  refreshGoogleAccessToken,
  revokeGoogleToken,
  waitForDeviceApproval,
  type DeviceAuthorization,
} from './googleDeviceAuthorization';

const client = { clientId: 'tv-client', clientSecret: 'tv-secret' };

const authorization: DeviceAuthorization = {
  deviceCode: 'device-code',
  userCode: 'ABCD-EFGH',
  verificationUrl: 'https://www.google.com/device',
  expiresAt: 100_000,
  pollIntervalSeconds: 5,
};

function jsonResponse(status: number, body: object): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

/** A fake clock that advances by each wait, so polling runs instantly. */
function createFakeClock() {
  let currentTime = 0;
  const waits: number[] = [];

  return {
    waits,
    now: () => currentTime,
    wait: async (milliseconds: number) => {
      waits.push(milliseconds);
      currentTime += milliseconds;
    },
  };
}

const fetchMock = jest.fn<typeof fetch>();
const originalFetch = globalThis.fetch;

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('waitForDeviceApproval', () => {
  it('keeps polling while approval is pending, then returns the tokens', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(428, { error: 'authorization_pending' }))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          access_token: 'access',
          expires_in: 3600,
          refresh_token: 'refresh',
          scope: 'openid https://www.googleapis.com/auth/youtube',
        }),
      );
    const clock = createFakeClock();

    const tokens = await waitForDeviceApproval(
      client,
      authorization,
      new AbortController().signal,
      clock,
    );

    expect(tokens).toEqual({
      accessToken: 'access',
      accessTokenExpiresAt: 10_000 + 3_600_000,
      refreshToken: 'refresh',
      grantedScopes: ['openid', 'https://www.googleapis.com/auth/youtube'],
      idToken: null,
    });
    expect(clock.waits).toEqual([5_000, 5_000]);
  });

  it('waits five seconds longer after each slow_down answer', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(403, { error: 'slow_down' }))
      .mockResolvedValueOnce(jsonResponse(403, { error: 'slow_down' }))
      .mockResolvedValueOnce(jsonResponse(200, { access_token: 'access' }));
    const clock = createFakeClock();

    await waitForDeviceApproval(client, authorization, new AbortController().signal, clock);

    expect(clock.waits).toEqual([5_000, 10_000, 15_000]);
  });

  it('reports a declined sign-in', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(403, { error: 'access_denied' }));

    await expect(
      waitForDeviceApproval(client, authorization, new AbortController().signal, createFakeClock()),
    ).rejects.toMatchObject({ reason: 'denied' });
  });

  it('stops with an expired error once the code expires', async () => {
    fetchMock.mockResolvedValue(jsonResponse(428, { error: 'authorization_pending' }));

    const result = waitForDeviceApproval(
      client,
      authorization,
      new AbortController().signal,
      createFakeClock(),
    );

    await expect(result).rejects.toBeInstanceOf(DeviceAuthorizationError);
    await expect(result).rejects.toMatchObject({ reason: 'expired' });
    expect(fetchMock).toHaveBeenCalledTimes(20);
  });

  it('sends the device code grant with the client credentials', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { access_token: 'access' }));

    await waitForDeviceApproval(client, authorization, new AbortController().signal, createFakeClock());

    const [, request] = fetchMock.mock.calls[0];
    expect(request?.body).toBe(
      'client_id=tv-client&client_secret=tv-secret&device_code=device-code&grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code',
    );
  });
});

describe('revokeGoogleToken', () => {
  it("posts the token to Google's revoke endpoint", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));

    await revokeGoogleToken('refresh-token');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://oauth2.googleapis.com/revoke',
      expect.objectContaining({ method: 'POST', body: 'token=refresh-token' }),
    );
  });

  it('treats a token Google already considers invalid as revoked', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: 'invalid_token' }));

    await expect(revokeGoogleToken('refresh-token')).resolves.toBeUndefined();
  });

  it('fails on any other answer, so access is never left granted unknowingly', async () => {
    // A 5xx answer is retried once, so both attempts fail here.
    fetchMock.mockResolvedValue(jsonResponse(503, { error: 'backend_error' }));

    await expect(revokeGoogleToken('refresh-token')).rejects.toBeInstanceOf(
      DeviceAuthorizationError,
    );
  });
});

describe('refreshGoogleAccessToken', () => {
  it('reports a revoked grant (invalid_grant) as expired', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: 'invalid_grant' }));

    await expect(refreshGoogleAccessToken(client, 'refresh-token')).rejects.toMatchObject({
      reason: 'expired',
    });
  });

  it('reports other failures as failed, which never erases data', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, { error: 'internal_failure' }));

    await expect(refreshGoogleAccessToken(client, 'refresh-token')).rejects.toMatchObject({
      reason: 'failed',
    });
  });
});
