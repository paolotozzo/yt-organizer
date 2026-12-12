import { describe, expect, it, jest } from '@jest/globals';

import {
  checkLatestUploads,
  checkLatestUploadsFromFeeds,
  FeedFallbackBreaker,
  UploadFeedsUnavailableError,
  type LatestUploadSources,
} from './latestUploadsApi';

// The API client counts quota units in the device's user data store, which these tests never reach.
jest.mock('@/features/youtube/quotaBudgetTracker', () => ({
  trySpendQuotaUnits: () => true,
  quotaUnitsUsedToday: () => null,
}));

const PUBLISHED_AT = Date.parse('2026-12-01T10:00:00Z');

function channelIds(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `UC${String(index).padStart(22, '0')}`);
}

/** Feeds fail for the channels in `failingChannelIds`; the API always answers. */
function buildSources(failingChannelIds: ReadonlySet<string>) {
  const fetchFromApi = jest.fn<LatestUploadSources['fetchFromApi']>(async () => PUBLISHED_AT);
  const sources: LatestUploadSources = {
    fetchFromFeed: async (channelId) => {
      if (failingChannelIds.has(channelId)) {
        throw new Error('feed unavailable');
      }

      return PUBLISHED_AT;
    },
    fetchFromApi,
  };

  return { sources, fetchFromApi };
}

describe('FeedFallbackBreaker', () => {
  it('allows fallbacks for 20% of the channels, then opens', () => {
    const breaker = new FeedFallbackBreaker(100);

    const allowed = Array.from({ length: 30 }, () => breaker.tryFallback()).filter(Boolean);

    expect(allowed).toHaveLength(20);
    expect(breaker.isOpen).toBe(true);
  });

  it('still allows a few fallbacks in a small run', () => {
    const breaker = new FeedFallbackBreaker(5);

    expect([breaker.tryFallback(), breaker.tryFallback(), breaker.tryFallback()]).toEqual([
      true,
      true,
      true,
    ]);
    expect(breaker.tryFallback()).toBe(false);
  });
});

describe('checkLatestUploads', () => {
  it('falls back to the API for the few channels whose feed failed', async () => {
    const ids = channelIds(50);
    const { sources, fetchFromApi } = buildSources(new Set(ids.slice(0, 5)));

    const result = await checkLatestUploads('token', ids, () => {}, sources);

    expect(fetchFromApi).toHaveBeenCalledTimes(5);
    expect(Object.keys(result.freshChecks)).toHaveLength(50);
    expect(result.stoppedBecause).toBeNull();
  });

  it('caps API calls and stops the run when most feeds fail', async () => {
    const ids = channelIds(200);
    const { sources, fetchFromApi } = buildSources(new Set(ids));

    const result = await checkLatestUploads('token', ids, () => {}, sources);

    expect(fetchFromApi).toHaveBeenCalledTimes(40);
    expect(result.stoppedBecause).toBeInstanceOf(UploadFeedsUnavailableError);
    expect(result.stoppedBecause?.message).toMatch(/^Latest upload sort is incomplete/);
  });
});

describe('checkLatestUploadsFromFeeds', () => {
  it('reports the channels whose feed failed and keeps the other checks', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { sources } = buildSources(new Set(['UC1']));

    const result = await checkLatestUploadsFromFeeds(
      ['UC0', 'UC1', 'UC2'],
      () => {},
      sources.fetchFromFeed,
    );

    expect(Object.keys(result.freshChecks).sort()).toEqual(['UC0', 'UC2']);
    expect(result.failedChannelIds).toEqual(['UC1']);
  });
});
