import { isLatestUploadCache } from '@/features/sorting/latestUploadCache';
import { shortenDescriptionsForCache } from '@/features/videos/cachedVideoDescription';
import { isChannelVideo, type ChannelVideo } from '@/features/videos/channelVideo';
import { youtubeCacheEntryNames } from '@/features/youtube/freshnessPolicy';
import { requestChannelFeed } from '@/features/youtube/rssFeedClient';
import {
  deleteCachedEntries,
  listCachedEntryKeys,
  readCachedEntries,
  readCachedEntry,
  writeCachedEntry,
} from '@/features/youtube/youtubeDataCache';
import { buildCacheKey, type CachedEntry } from '@/features/youtube/youtubeDataCacheKeys';

import type { CachedChannelFeeds, ChannelFeedSources } from './channelFeedStore';

/** The cached feed of each channel that has one, fresh or not. Reading costs no request. */
async function readCachedChannelFeeds(
  userId: string,
  channelIds: readonly string[],
): Promise<CachedChannelFeeds> {
  const entries = await readCachedEntries(
    userId,
    channelIds.map(youtubeCacheEntryNames.channelFeedVideos),
    isChannelVideoList,
  );
  const cachedFeeds = new Map<string, CachedEntry<ChannelVideo[]>>();

  for (const channelId of channelIds) {
    const entry = entries.get(youtubeCacheEntryNames.channelFeedVideos(channelId));

    if (entry) {
      const isOutdated = wasSavedBeforeShortsLinks(entry);
      cachedFeeds.set(channelId, isOutdated ? { ...entry, storedAt: 0 } : entry);
    }
  }

  return cachedFeeds;
}

/**
 * Whether the feed was saved before the app read which videos YouTube links as Shorts. Such a
 * feed still shows, but counts as outdated, so it is read again at once and Hide Shorts can
 * tell which channels post mostly Shorts (see longVideoFeeds.ts).
 */
export function wasSavedBeforeShortsLinks(entry: CachedEntry<ChannelVideo[]>): boolean {
  return (
    entry.value.length > 0 &&
    entry.value.every((video) => typeof video.isLinkedAsShort !== 'boolean')
  );
}

/** Where a user's channel feeds come from: the device cache, then YouTube's free feeds. */
export function createChannelFeedSources(userId: string): ChannelFeedSources {
  return {
    readCachedFeeds: (channelIds) => readCachedChannelFeeds(userId, channelIds),
    requestFeed: requestChannelFeed,
    // Cached with shortened descriptions; the screens get the full ones.
    saveFeed: (channelId, feed) =>
      writeCachedEntry(
        userId,
        youtubeCacheEntryNames.channelFeedVideos(channelId),
        shortenDescriptionsForCache(feed.value),
        feed.storedAt,
      ),
    readLatestUploads: async () => {
      const entry = await readCachedEntry(
        userId,
        youtubeCacheEntryNames.latestUploads,
        isLatestUploadCache,
      );
      return entry?.value ?? {};
    },
    saveLatestUploads: (latestUploads) =>
      writeCachedEntry(userId, youtubeCacheEntryNames.latestUploads, latestUploads),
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
