import { shortenDescriptionsForCache } from '@/features/videos/cachedVideoDescription';
import { isChannelVideo, type ChannelVideo } from '@/features/videos/channelVideo';
import { fetchVideosFromFeed } from '@/features/youtube/channelUploadsFeed';
import { youtubeCacheEntryNames } from '@/features/youtube/youtubeCachePolicy';
import {
  deleteCachedEntries,
  listCachedEntryKeys,
  readCachedEntry,
  writeCachedEntry,
} from '@/features/youtube/youtubeDataCache';
import { buildCacheKey, type CachedEntry } from '@/features/youtube/youtubeDataCacheKeys';
import { mapWithConcurrency } from '@/utils/mapWithConcurrency';

import type { CachedChannelFeeds, ChannelFeedSources } from './channelFeedStore';

/** Cached feeds read from the device at once. */
const CONCURRENT_READ_LIMIT = 8;

/** The cached feed of each channel that has one, fresh or not. Reading costs no request. */
async function readCachedChannelFeeds(
  userId: string,
  channelIds: readonly string[],
): Promise<CachedChannelFeeds> {
  const entries = await mapWithConcurrency(channelIds, CONCURRENT_READ_LIMIT, (channelId) =>
    readCachedEntry(userId, youtubeCacheEntryNames.channelFeedVideos(channelId), isChannelVideoList),
  );
  const cachedFeeds = new Map<string, CachedEntry<ChannelVideo[]>>();

  channelIds.forEach((channelId, index) => {
    const entry = entries[index];

    if (entry) {
      cachedFeeds.set(channelId, entry);
    }
  });

  return cachedFeeds;
}

/** One try at a channel's free uploads feed; the store tries failed ones again later. */
async function fetchChannelFeed(channelId: string): Promise<ChannelVideo[]> {
  return fetchVideosFromFeed(channelId, { retryDelaysMs: [] });
}

/** Where a user's channel feeds come from: the device cache, then YouTube's free feeds. */
export function createChannelFeedSources(userId: string): ChannelFeedSources {
  return {
    readCachedFeeds: (channelIds) => readCachedChannelFeeds(userId, channelIds),
    fetchFeed: fetchChannelFeed,
    // Cached with shortened descriptions; the screens get the full ones.
    saveFeed: (channelId, feed) =>
      writeCachedEntry(
        userId,
        youtubeCacheEntryNames.channelFeedVideos(channelId),
        shortenDescriptionsForCache(feed.value),
        feed.storedAt,
      ),
  };
}

/**
 * Cache keys of channel feeds the topic feeds no longer read, because the channel left every
 * topic. Keys of other users and other cached data are never included.
 */
export function findUnusedChannelFeedKeys(
  storedKeys: readonly string[],
  userId: string,
  channelIdsInTopics: ReadonlySet<string>,
): string[] {
  const feedKeyPrefix = buildCacheKey(userId, youtubeCacheEntryNames.channelFeedVideos(''));

  return storedKeys.filter(
    (key) =>
      key.startsWith(feedKeyPrefix) && !channelIdsInTopics.has(key.slice(feedKeyPrefix.length)),
  );
}

/**
 * Deletes the cached feeds of channels that are in no topic any more, so the cache doesn't
 * keep growing as topics change. Reading a feed again later is free.
 */
export async function deleteUnusedChannelFeeds(
  userId: string,
  channelIdsInTopics: ReadonlySet<string>,
): Promise<void> {
  const unusedKeys = findUnusedChannelFeedKeys(
    await listCachedEntryKeys(),
    userId,
    channelIdsInTopics,
  );

  if (unusedKeys.length > 0) {
    await deleteCachedEntries(unusedKeys);
  }
}

function isChannelVideoList(value: unknown): value is ChannelVideo[] {
  return Array.isArray(value) && value.every(isChannelVideo);
}
