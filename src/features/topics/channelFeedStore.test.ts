import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { ChannelVideo } from '@/features/videos/channelVideo';
import { youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';
import type { CachedEntry } from '@/features/youtube/youtubeDataCacheKeys';

import { ChannelFeedStore, FAILED_FEED_RETRY_DELAYS_MILLISECONDS } from './channelFeedStore';

const FIRST_RETRY_DELAY = FAILED_FEED_RETRY_DELAYS_MILLISECONDS[0];

function buildVideos(videoId: string): ChannelVideo[] {
  return [{ videoId } as ChannelVideo];
}

function buildStore(cachedFeeds: Record<string, CachedEntry<ChannelVideo[]>> = {}) {
  const failingChannelIds = new Set<string>();
  const fetchFeed = jest.fn(async (channelId: string) => {
    if (failingChannelIds.has(channelId)) {
      throw new Error('503');
    }

    return buildVideos(`new-${channelId}`);
  });
  const store = new ChannelFeedStore({
    readCachedFeeds: async (channelIds) =>
      new Map(
        channelIds
          .filter((channelId) => channelId in cachedFeeds)
          .map((channelId) => [channelId, cachedFeeds[channelId]]),
      ),
    fetchFeed,
    saveFeed: async () => {},
  });

  return { store, fetchFeed, failingChannelIds };
}

/** Lets the requests going on finish, without reaching the next retry. */
async function settle() {
  await jest.advanceTimersByTimeAsync(0);
}

describe('ChannelFeedStore', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('requests only missing and stale feeds, and again once the others get stale', async () => {
    const { store, fetchFeed } = buildStore({
      recent: { storedAt: Date.now(), value: buildVideos('cached-recent') },
      stale: {
        storedAt: Date.now() - youtubeCacheMaxAge.channelFeedVideos - 1,
        value: buildVideos('cached-stale'),
      },
    });
    const channelIds = ['recent', 'stale', 'missing'];

    store.watch(channelIds);
    await settle();
    expect(fetchFeed.mock.calls.map(([channelId]) => channelId)).toEqual(['stale', 'missing']);

    await store.checkStaleFeeds(channelIds);
    expect(fetchFeed).toHaveBeenCalledTimes(2);

    await jest.advanceTimersByTimeAsync(youtubeCacheMaxAge.channelFeedVideos + 1);
    await store.checkStaleFeeds(channelIds);
    expect(fetchFeed).toHaveBeenCalledTimes(5);
  });

  it('never shows stale feeds without saying they are being checked', async () => {
    const { store } = buildStore({ stale: { storedAt: 0, value: buildVideos('cached') } });
    const wereStaleFeedsShownAsChecked: boolean[] = [];
    store.subscribe(() => {
      const snapshot = store.getSnapshot();
      const isStale = snapshot.videosByChannelId.get('stale')?.[0].videoId === 'cached';
      wereStaleFeedsShownAsChecked.push(isStale && !snapshot.checkingChannelIds.has('stale'));
    });

    store.watch(['stale']);
    await settle();

    expect(wereStaleFeedsShownAsChecked).not.toContain(true);
    expect(store.getSnapshot().videosByChannelId.get('stale')).toEqual(buildVideos('new-stale'));
  });

  it('requests a channel two screens ask for only once', async () => {
    const { store, fetchFeed } = buildStore();

    store.watch(['shared', 'first']);
    store.watch(['shared', 'second']);
    await settle();

    expect(fetchFeed).toHaveBeenCalledTimes(3);
  });

  it('keeps old videos of a failed channel, reports it, and retries it quietly', async () => {
    const { store, fetchFeed, failingChannelIds } = buildStore({
      busy: { storedAt: 0, value: buildVideos('cached') },
    });
    failingChannelIds.add('busy');

    store.watch(['busy', 'working']);
    await settle();
    expect([...store.getSnapshot().failedChannelIds]).toEqual(['busy']);
    expect(store.getSnapshot().videosByChannelId.get('busy')).toEqual(buildVideos('cached'));

    failingChannelIds.clear();
    fetchFeed.mockClear();
    const checkingCounts: number[] = [];
    store.subscribe(() => checkingCounts.push(store.getSnapshot().checkingChannelIds.size));
    await jest.advanceTimersByTimeAsync(FIRST_RETRY_DELAY);

    expect(fetchFeed.mock.calls).toEqual([['busy']]);
    expect(store.getSnapshot().failedChannelIds.size).toBe(0);
    expect(store.getSnapshot().videosByChannelId.get('busy')).toEqual(buildVideos('new-busy'));
    expect(Math.max(...checkingCounts)).toBe(0);
  });

  it('waits longer before each retry, and stops once no screen shows the channel', async () => {
    const { store, fetchFeed, failingChannelIds } = buildStore();
    failingChannelIds.add('busy');
    const stopWatching = store.watch(['busy']);
    await settle();

    await jest.advanceTimersByTimeAsync(FIRST_RETRY_DELAY);
    expect(fetchFeed).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(FIRST_RETRY_DELAY);
    expect(fetchFeed).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(FAILED_FEED_RETRY_DELAYS_MILLISECONDS[1]);
    expect(fetchFeed).toHaveBeenCalledTimes(3);

    stopWatching();
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(fetchFeed).toHaveBeenCalledTimes(3);
  });

  it('requests nothing more once disposed', async () => {
    const { store, fetchFeed, failingChannelIds } = buildStore();
    failingChannelIds.add('busy');
    store.watch(['busy']);
    await settle();

    store.dispose();
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(fetchFeed).toHaveBeenCalledTimes(1);
  });
});
