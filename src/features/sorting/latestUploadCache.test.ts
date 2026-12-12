import { describe, expect, it } from '@jest/globals';

import {
  isLatestUploadCache,
  keepSubscribedChannels,
  type LatestUploadCache,
} from './latestUploadCache';

const HOUR = 60 * 60 * 1000;
const now = 100 * HOUR;

const cache: LatestUploadCache = {
  fresh: { checkedAt: now - HOUR, latestUploadAt: 5 },
  stale: { checkedAt: now - 10 * HOUR, latestUploadAt: 7 },
};

describe('keepSubscribedChannels', () => {
  it('forgets unsubscribed channels', () => {
    expect(keepSubscribedChannels(cache, new Set(['stale', 'new']))).toEqual({
      stale: cache.stale,
    });
  });
});

describe('isLatestUploadCache', () => {
  it('accepts valid checks, including channels without uploads', () => {
    expect(isLatestUploadCache({ ...cache, noUploads: { checkedAt: 1, latestUploadAt: null } })).toBe(
      true,
    );
  });

  it('rejects malformed data', () => {
    expect(isLatestUploadCache({ broken: { checkedAt: 'yesterday' } })).toBe(false);
    expect(isLatestUploadCache([1, 2])).toBe(false);
    expect(isLatestUploadCache(null)).toBe(false);
  });
});
