import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { LatestUploadCache } from '@/features/sorting/latestUploadCache';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import {
  FAILED_FEED_RETRY_DELAYS_MILLISECONDS,
  feedRequestLimits,
  LATEST_UPLOADS_SAVE_DELAY_MILLISECONDS,
  MANUAL_REFRESH_MINIMUM_AGE_MILLISECONDS,
  youtubeCacheMaxAge,
} from '@/features/youtube/freshnessPolicy';
import type { FeedAnswer } from '@/features/youtube/rssFeedClient';
import type { CachedEntry } from '@/features/youtube/youtubeDataCacheKeys';

import { ChannelFeedStore, type CachedChannelFeeds } from './channelFeedStore';

const FIRST_RETRY_DELAY = FAILED_FEED_RETRY_DELAYS_MILLISECONDS[0];
const NEW_UPLOAD_AT = 1_000;
const UNREACHABLE: FeedAnswer = { kind: 'unreachable' };
const BUSY: FeedAnswer = { kind: 'busy', retryAfterMilliseconds: null };

function buildVideos(videoId: string): ChannelVideo[] {
  return [{ videoId, publishedAt: NEW_UPLOAD_AT } as ChannelVideo];
}

function buildStore(
  cachedFeeds: Record<string, CachedEntry<ChannelVideo[]>> = {},
  cachedLatestUploads: LatestUploadCache = {},
) {
  /** Answers other than a feed, by channel. */
  const troubles = new Map<string, FeedAnswer>();
  const requestFeed = jest.fn(
    async (channelId: string): Promise<FeedAnswer> =>
      troubles.get(channelId) ?? { kind: 'feed', videos: buildVideos(`new-${channelId}`) },
  );
  const readCachedFeeds = jest.fn(
    async (channelIds: readonly string[]): Promise<CachedChannelFeeds> =>
      new Map(
        channelIds
          .filter((channelId) => channelId in cachedFeeds)
          .map((channelId) => [channelId, cachedFeeds[channelId]]),
      ),
  );
  const saveFeed = jest.fn(async () => {});
  const saveLatestUploads = jest.fn(async (_uploads: LatestUploadCache) => {});
  const store = new ChannelFeedStore({
    readCachedFeeds,
    requestFeed,
    saveFeed,
    readLatestUploads: async () => cachedLatestUploads,
    saveLatestUploads,
  });

  return { store, requestFeed, readCachedFeeds, saveFeed, saveLatestUploads, troubles };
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
    const { store, requestFeed } = buildStore({
      recent: { storedAt: Date.now(), value: buildVideos('cached-recent') },
      stale: {
        storedAt: Date.now() - youtubeCacheMaxAge.channelFeedVideos - 1,
        value: buildVideos('cached-stale'),
      },
    });
    const channelIds = ['recent', 'stale', 'missing'];

    store.watch(channelIds);
    await settle();
    expect(requestFeed.mock.calls.map(([channelId]) => channelId)).toEqual(['stale', 'missing']);

    await store.checkStaleFeeds(channelIds);
    expect(requestFeed).toHaveBeenCalledTimes(2);

    await jest.advanceTimersByTimeAsync(youtubeCacheMaxAge.channelFeedVideos + 1);
    await store.checkStaleFeeds(channelIds);
    expect(requestFeed).toHaveBeenCalledTimes(5);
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
    const { store, requestFeed } = buildStore();

    store.watch(['shared', 'first']);
    store.watch(['shared', 'second']);
    await settle();

    expect(requestFeed).toHaveBeenCalledTimes(3);
  });

  it('keeps old videos of a failed channel, reports it, and retries it quietly', async () => {
    const { store, requestFeed, troubles } = buildStore({
      busy: { storedAt: 0, value: buildVideos('cached') },
    });
    troubles.set('busy', UNREACHABLE);

    store.watch(['busy', 'working']);
    await settle();
    expect([...store.getSnapshot().failedChannelIds]).toEqual(['busy']);
    expect(store.getSnapshot().videosByChannelId.get('busy')).toEqual(buildVideos('cached'));

    troubles.clear();
    requestFeed.mockClear();
    const checkingCounts: number[] = [];
    store.subscribe(() => checkingCounts.push(store.getSnapshot().checkingChannelIds.size));
    await jest.advanceTimersByTimeAsync(FIRST_RETRY_DELAY);

    expect(requestFeed.mock.calls).toEqual([['busy']]);
    expect(store.getSnapshot().failedChannelIds.size).toBe(0);
    expect(store.getSnapshot().videosByChannelId.get('busy')).toEqual(buildVideos('new-busy'));
    expect(Math.max(...checkingCounts)).toBe(0);
  });

  it('waits longer before each retry, and stops once no screen shows the channel', async () => {
    const { store, requestFeed, troubles } = buildStore();
    troubles.set('busy', UNREACHABLE);
    const stopWatching = store.watch(['busy']);
    await settle();

    await jest.advanceTimersByTimeAsync(FIRST_RETRY_DELAY);
    expect(requestFeed).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(FIRST_RETRY_DELAY);
    expect(requestFeed).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(FAILED_FEED_RETRY_DELAYS_MILLISECONDS[1]);
    expect(requestFeed).toHaveBeenCalledTimes(3);

    stopWatching();
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(requestFeed).toHaveBeenCalledTimes(3);
  });

  it('requests nothing more once disposed', async () => {
    const { store, requestFeed, troubles } = buildStore();
    troubles.set('busy', UNREACHABLE);
    store.watch(['busy']);
    await settle();

    store.dispose();
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(requestFeed).toHaveBeenCalledTimes(1);
  });

  it('shows feeds as they arrive, while the others are still checked', async () => {
    const { store, requestFeed } = buildStore();
    requestFeed.mockImplementation(async (channelId) => {
      if (channelId === 'slow') {
        await new Promise((resolve) => setTimeout(resolve, 10_000));
      }

      return { kind: 'feed', videos: buildVideos(`new-${channelId}`) };
    });
    store.watch(['quick', 'slow']);
    await jest.advanceTimersByTimeAsync(2_000);

    expect([...store.getSnapshot().videosByChannelId.keys()]).toEqual(['quick']);
    expect([...store.getSnapshot().checkedChannelIds]).toEqual(['quick']);
    expect(store.getSnapshot().checkingChannelIds.size).toBe(2);
  });

  it('leaves out feeds read moments ago when the person refreshes', async () => {
    const { store, requestFeed } = buildStore();
    store.watch(['channel']);
    await settle();

    await store.refresh(['channel']);
    expect(requestFeed).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(MANUAL_REFRESH_MINIMUM_AGE_MILLISECONDS);
    await store.refresh(['channel']);
    expect(requestFeed).toHaveBeenCalledTimes(2);
  });

  it('keeps the videos of a channel YouTube says it does not know, without calling it failed', async () => {
    const { store, saveFeed, troubles } = buildStore({
      known: { storedAt: 0, value: buildVideos('cached') },
    });
    troubles.set('known', { kind: 'missing' });
    troubles.set('unknown', { kind: 'missing' });
    store.watch(['known', 'unknown']);
    await settle();

    const { videosByChannelId, failedChannelIds } = store.getSnapshot();
    expect(videosByChannelId.get('known')).toEqual(buildVideos('cached'));
    expect(videosByChannelId.get('unknown')).toEqual([]);
    expect(failedChannelIds.size).toBe(0);
    expect(saveFeed).not.toHaveBeenCalled();
  });

  it('ends the check when YouTube is busy, and asks for the rest after the pause', async () => {
    const { store, requestFeed } = buildStore();
    requestFeed.mockResolvedValue(BUSY);
    const channelIds = Array.from({ length: 40 }, (_, index) => `channel-${index}`);
    store.watch(channelIds);
    await settle();
    expect(store.getSnapshot().failedChannelIds.size).toBe(40);
    expect(store.getSnapshot().checkingChannelIds.size).toBe(0);
    expect(requestFeed.mock.calls.length).toBeLessThan(10);

    requestFeed.mockResolvedValue({ kind: 'feed', videos: [] });
    await jest.advanceTimersByTimeAsync(feedRequestLimits.firstPauseMilliseconds);
    expect(store.getSnapshot().failedChannelIds.size).toBe(0);
  });

  it('after a pause, asks first for the channel the screen opened last', async () => {
    const { store, requestFeed } = buildStore();
    requestFeed.mockResolvedValue(BUSY);
    store.watch(Array.from({ length: 40 }, (_, index) => `topic-channel-${index}`));
    await settle();
    store.watch(['open-channel']);
    await settle();

    requestFeed.mockClear();
    requestFeed.mockResolvedValue({ kind: 'feed', videos: [] });
    await jest.advanceTimersByTimeAsync(feedRequestLimits.firstPauseMilliseconds);
    expect(requestFeed.mock.calls[0][0]).toBe('open-channel');
  });

  it('still loads feeds after the device storage failed once', async () => {
    const { store, readCachedFeeds } = buildStore();
    readCachedFeeds.mockRejectedValueOnce(new Error('storage'));
    store.watch(['first']);
    store.watch(['second']);
    await settle();

    expect([...store.getSnapshot().videosByChannelId.keys()]).toEqual(['first', 'second']);
  });

  describe('for the sort by latest upload', () => {
    it('keeps and saves only upload times, and forgets unsubscribed channels', async () => {
      const recentUpload = { checkedAt: Date.now(), latestUploadAt: 500 };
      const { store, requestFeed, saveFeed, saveLatestUploads } = buildStore(
        {},
        { recent: recentUpload, unsubscribed: recentUpload },
      );
      store.watchLatestUploads(['recent', 'new']);
      await settle();

      expect(requestFeed.mock.calls).toEqual([['new']]);
      expect(store.getSnapshot().videosByChannelId.size).toBe(0);
      expect(store.getSnapshot().latestUploadAtByChannelId.get('new')).toBe(NEW_UPLOAD_AT);
      expect(saveFeed).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(LATEST_UPLOADS_SAVE_DELAY_MILLISECONDS);
      expect(Object.keys(saveLatestUploads.mock.calls[0][0]).sort()).toEqual(['new', 'recent']);
    });

    it('does not overwrite the saved times while only topics are open', async () => {
      const { store, saveLatestUploads } = buildStore();
      store.watch(['channel']);
      await jest.advanceTimersByTimeAsync(10 * LATEST_UPLOADS_SAVE_DELAY_MILLISECONDS);

      expect(saveLatestUploads).not.toHaveBeenCalled();
    });
  });

  describe('getFeedNow', () => {
    it('uses recent usable videos in memory, and asks YouTube otherwise', async () => {
      const { store, requestFeed } = buildStore({
        channel: { storedAt: Date.now(), value: buildVideos('cached') },
      });
      store.watch(['channel']);
      await settle();

      expect(await store.getFeedNow('channel')).toEqual(buildVideos('cached'));
      expect(requestFeed).not.toHaveBeenCalled();
      expect(await store.getFeedNow('channel', () => false)).toEqual(buildVideos('new-channel'));
    });

    it('answers null when the feed cannot tell', async () => {
      const { store, troubles } = buildStore();
      troubles.set('busy', BUSY);
      troubles.set('missing', { kind: 'missing' });

      expect(await store.getFeedNow('busy')).toBeNull();
      expect(await store.getFeedNow('missing')).toBeNull();
    });
  });
});
