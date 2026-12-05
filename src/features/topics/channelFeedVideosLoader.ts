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
import {
  buildCacheKey,
  isCacheEntryFresh,
  type CachedEntry,
} from '@/features/youtube/youtubeDataCacheKeys';
import { mapWithConcurrency } from '@/utils/mapWithConcurrency';

/** Parallel feed requests; the same limit the inbox uses when it checks latest uploads. */
const CONCURRENT_REQUEST_LIMIT = 8;

export type ChannelVideosByChannelId = ReadonlyMap<string, ChannelVideo[]>;

export type CachedChannelFeeds = ReadonlyMap<string, CachedEntry<ChannelVideo[]>>;

/** The cached feed of each channel that has one, fresh or not. Reading costs no request. */
export async function readCachedChannelFeeds(
  userId: string,
  channelIds: readonly string[],
): Promise<CachedChannelFeeds> {
  const entries = await mapWithConcurrency(channelIds, CONCURRENT_REQUEST_LIMIT, (channelId) =>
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

/** Channels without a cached feed, or whose cached feed is older than the maximum age. */
export function findChannelsWithStaleFeeds(
  cachedFeeds: CachedChannelFeeds,
  channelIds: readonly string[],
  now: number,
  maxAgeMilliseconds: number,
): string[] {
  return channelIds.filter((channelId) => {
    const entry = cachedFeeds.get(channelId);
    return !entry || !isCacheEntryFresh(entry, now, maxAgeMilliseconds);
  });
}

export type ChannelFeedsFetchResult = {
  videosByChannelId: ChannelVideosByChannelId;
  /** Channels whose feed could not be read; their cached videos, if any, are still valid. */
  failedChannelIds: string[];
};

/**
 * Reads the free uploads feed of every given channel, a few at a time, and caches each one
 * with shortened descriptions; the returned videos keep their full descriptions.
 * A channel whose feed fails is skipped; the Data API is never asked, so this costs no quota.
 */
export async function fetchChannelFeeds(
  userId: string,
  channelIds: readonly string[],
  onProgress: (checkedCount: number) => void,
): Promise<ChannelFeedsFetchResult> {
  const videosByChannelId = new Map<string, ChannelVideo[]>();
  const failedChannelIds: string[] = [];

  await mapWithConcurrency(
    channelIds,
    CONCURRENT_REQUEST_LIMIT,
    async (channelId) => {
      try {
        const videos = await fetchVideosFromFeed(channelId);
        videosByChannelId.set(channelId, videos);
        await writeCachedEntry(
          userId,
          youtubeCacheEntryNames.channelFeedVideos(channelId),
          shortenDescriptionsForCache(videos),
        );
      } catch (error) {
        failedChannelIds.push(channelId);
        console.warn(`Could not read the uploads feed of channel ${channelId}`, error);
      }
    },
    onProgress,
  );

  return { videosByChannelId, failedChannelIds };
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
