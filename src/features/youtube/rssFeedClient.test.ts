import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { monitoredFetch } from '@/features/network/monitoredFetch';

import { parseRetryAfter, requestChannelFeed } from './rssFeedClient';

jest.mock('@/features/network/monitoredFetch', () => ({ monitoredFetch: jest.fn() }));

const mockMonitoredFetch = jest.mocked(monitoredFetch);

function answerWith(status: number, body = '', headers: Record<string, string> = {}) {
  mockMonitoredFetch.mockResolvedValue(new Response(body, { status, headers }));
}

describe('requestChannelFeed', () => {
  beforeEach(() => {
    mockMonitoredFetch.mockReset();
  });

  it('tells apart the ways YouTube can answer', async () => {
    answerWith(404);
    expect(await requestChannelFeed('UC1')).toEqual({ kind: 'missing' });

    answerWith(503, '', { 'retry-after': '120' });
    expect(await requestChannelFeed('UC1')).toEqual({
      kind: 'busy',
      retryAfterMilliseconds: 120_000,
    });

    answerWith(200, '<html>Before you continue</html>');
    expect(await requestChannelFeed('UC1')).toEqual({ kind: 'invalid' });

    mockMonitoredFetch.mockRejectedValue(new TypeError('Network request failed'));
    expect(await requestChannelFeed('UC1')).toEqual({ kind: 'unreachable' });
  });
});

describe('parseRetryAfter', () => {
  const now = Date.parse('2026-12-12T10:00:00Z');

  it('reads seconds and dates, and ignores anything else', () => {
    expect(parseRetryAfter('30', now)).toBe(30_000);
    expect(parseRetryAfter('Sat, 12 Dec 2026 10:01:00 GMT', now)).toBe(60_000);
    expect(parseRetryAfter('Sat, 12 Dec 2026 09:00:00 GMT', now)).toBeNull();
    expect(parseRetryAfter('soon', now)).toBeNull();
    expect(parseRetryAfter(null, now)).toBeNull();
  });
});
