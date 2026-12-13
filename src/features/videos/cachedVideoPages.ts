import { API_DATA_REFRESH_AGE_MILLISECONDS } from '@/features/youtube/apiDataRetention';
import type { CachedEntry } from '@/features/youtube/youtubeDataCacheKeys';

import type { ChannelVideo, VideosPage } from './channelVideo';
import { mergeNewerFirstPage } from './mergeNewerFirstPage';

/**
 * A list keeps at most this many videos on the device, three pages of 50: enough for the
 * pages a person scrolls through and for a Videos tab that loads more to make up for its Shorts.
 */
export const MAX_CACHED_VIDEOS = 150;

/** Whether the list is small enough to keep on the device. */
export function fitsInVideoCache(page: VideosPage): boolean {
  return page.videos.length <= MAX_CACHED_VIDEOS;
}

/**
 * The loaded pages with the next one added at the end, skipping videos already listed, which
 * can happen when the list changes between pages.
 */
export function appendVideosPage<Video extends ChannelVideo>(
  loadedPages: VideosPage<Video>,
  nextPage: VideosPage<Video>,
  now: number,
): VideosPage<Video> {
  const listedVideoIds = new Set(loadedPages.videos.map((video) => video.videoId));

  return {
    videos: [
      ...loadedPages.videos,
      ...nextPage.videos.filter((video) => !listedVideoIds.has(video.videoId)),
    ],
    nextPageToken: nextPage.nextPageToken,
    olderPagesFetchedAt: loadedPages.olderPagesFetchedAt ?? now,
  };
}

/**
 * A fresh first page with the further pages saved before, so they still show when YouTube
 * can't be asked. The saved videos are kept only while they line up with the fresh page (see
 * mergeNewerFirstPage) and are recent enough to keep.
 */
export function keepCachedOlderPages<Video extends ChannelVideo>(
  cachedEntry: CachedEntry<VideosPage<Video>>,
  freshFirstPage: VideosPage<Video>,
  now: number,
): VideosPage<Video> {
  const merged = mergeNewerFirstPage(cachedEntry.value, freshFirstPage);

  if (merged === freshFirstPage) {
    return freshFirstPage;
  }

  // The kept videos came from the cached first page and any pages after it.
  const olderPagesFetchedAt = Math.min(
    cachedEntry.value.olderPagesFetchedAt ?? cachedEntry.storedAt,
    cachedEntry.storedAt,
  );

  return isPastRefreshAge(olderPagesFetchedAt, now)
    ? freshFirstPage
    : { ...merged, olderPagesFetchedAt };
}

/**
 * Whether the saved further pages are too old to show: they are then fetched again with the
 * first page rather than kept towards YouTube's 30-day limit.
 */
export function hasOutdatedOlderPages(page: VideosPage, now: number): boolean {
  return page.olderPagesFetchedAt !== undefined && isPastRefreshAge(page.olderPagesFetchedAt, now);
}

function isPastRefreshAge(fetchedAt: number, now: number): boolean {
  const age = now - fetchedAt;
  return age < 0 || age >= API_DATA_REFRESH_AGE_MILLISECONDS;
}
