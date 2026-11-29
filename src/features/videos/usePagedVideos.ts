import { useCallback, useState } from 'react';

import { YoutubeApiError } from '@/features/youtube/youtubeApiClient';
import {
  useCachedYoutubeResource,
  type CachedResourceState,
} from '@/features/youtube/useCachedYoutubeResource';

import type { ChannelVideo, VideosPage } from './channelVideo';

type PagedVideosOptions<Video extends ChannelVideo> = {
  userId: string;
  /** Cache entry of the first page. */
  entryName: string;
  maxAgeMilliseconds: number;
  isValidPage: (value: unknown) => value is VideosPage<Video>;
  /** Must be stable (wrapped in useCallback); null asks for the first page. */
  fetchPage: (pageToken: string | null) => Promise<VideosPage<Video>>;
  /** See useCachedYoutubeResource; must be stable too. */
  isCachedValueStillCurrent?: (cachedPage: VideosPage<Video>) => Promise<boolean>;
};

export type PagedVideos<Video extends ChannelVideo> = {
  /** The loaded value holds every page loaded so far. */
  state: CachedResourceState<VideosPage<Video>>;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  /** Error from the last "load more", shown under the list without hiding it. */
  loadMoreErrorMessage: string | null;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
};

/**
 * A list of videos that loads page by page. The first page is cached; older pages load on
 * demand and are not cached.
 */
export function usePagedVideos<Video extends ChannelVideo>({
  userId,
  entryName,
  maxAgeMilliseconds,
  isValidPage,
  fetchPage,
  isCachedValueStillCurrent,
}: PagedVideosOptions<Video>): PagedVideos<Video> {
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreErrorMessage, setLoadMoreErrorMessage] = useState<string | null>(null);

  const fetchFirstPage = useCallback(async () => fetchPage(null), [fetchPage]);

  const { state, isRefreshing, refresh, updateLoadedValue } = useCachedYoutubeResource({
    userId,
    entryName,
    maxAgeMilliseconds,
    isValidValue: isValidPage,
    fetchFreshValue: fetchFirstPage,
    fallbackErrorMessage: 'Could not load the videos. Pull down to try again.',
    isCachedValueStillCurrent,
  });

  const nextPageToken = state.status === 'loaded' ? state.value.nextPageToken : null;

  const loadMore = useCallback(async () => {
    if (!nextPageToken || isLoadingMore) {
      return;
    }

    setIsLoadingMore(true);
    setLoadMoreErrorMessage(null);

    try {
      const nextPage = await fetchPage(nextPageToken);
      updateLoadedValue((loadedPages) => ({
        videos: appendNewVideos(loadedPages.videos, nextPage.videos),
        nextPageToken: nextPage.nextPageToken,
      }));
    } catch (error) {
      setLoadMoreErrorMessage(
        error instanceof YoutubeApiError ? error.message : 'Could not load more videos.',
      );
    } finally {
      setIsLoadingMore(false);
    }
  }, [fetchPage, isLoadingMore, nextPageToken, updateLoadedValue]);

  const refreshFirstPage = useCallback(async () => {
    setLoadMoreErrorMessage(null);
    await refresh();
  }, [refresh]);

  return {
    state,
    isRefreshing,
    isLoadingMore,
    loadMoreErrorMessage,
    refresh: refreshFirstPage,
    loadMore,
  };
}

/** Skips videos already listed, which can happen when the list changes between pages. */
function appendNewVideos<Video extends ChannelVideo>(
  currentVideos: Video[],
  nextVideos: Video[],
): Video[] {
  const listedVideoIds = new Set(currentVideos.map((video) => video.videoId));
  return [...currentVideos, ...nextVideos.filter((video) => !listedVideoIds.has(video.videoId))];
}
