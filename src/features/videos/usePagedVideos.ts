import { useCallback, useEffect, useMemo, useState } from 'react';

import { YoutubeApiError } from '@/features/youtube/youtubeApiClient';
import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import type {
  YoutubeResourceDefinition,
  YoutubeResourceProblem,
  YoutubeResourceState,
} from '@/features/youtube/youtubeResource';

import { shortenPageDescriptionsForCache } from './cachedVideoDescription';
import {
  appendVideosPage,
  fitsInVideoCache,
  hasOutdatedOlderPages,
  keepCachedOlderPages,
} from './cachedVideoPages';
import type { ChannelVideo, VideosPage } from './channelVideo';
import { mergeNewerFirstPage } from './mergeNewerFirstPage';
import { i18n } from '@/i18n/i18n';

type PagedVideosOptions<Video extends ChannelVideo> = {
  /** Cache entry of the first page. */
  entryName: string;
  maxAgeMilliseconds: number;
  isValidPage: (value: unknown) => value is VideosPage<Video>;
  /** Must be stable (wrapped in useCallback); null asks for the first page. */
  fetchPage: (pageToken: string | null) => Promise<VideosPage<Video>>;
  /** See YoutubeResourceDefinition. */
  freeCheck?: YoutubeResourceDefinition<VideosPage<Video>>['freeCheck'];
  /** False to load nothing; the list then shows as loading. */
  isEnabled?: boolean;
};

export type PagedVideos<Video extends ChannelVideo> = {
  /** The loaded value holds every page loaded so far. */
  state: YoutubeResourceState<VideosPage<Video>>;
  isRefreshing: boolean;
  /** True while videos past their maximum age are checked for newer ones on their own. */
  isChecking: boolean;
  /** Why the videos shown may be out of date, if their last check failed. */
  problem: YoutubeResourceProblem | null;
  isLoadingMore: boolean;
  /** Error from the last "load more", shown under the list without hiding it. */
  loadMoreErrorMessage: string | null;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
};

/**
 * A list of videos that loads page by page. The pages loaded are cached, up to
 * MAX_CACHED_VIDEOS videos, so they still show when YouTube can't be asked; a fresh first page
 * keeps the saved pages after it while they line up.
 */
export function usePagedVideos<Video extends ChannelVideo>({
  entryName,
  maxAgeMilliseconds,
  isValidPage,
  fetchPage,
  freeCheck,
  isEnabled = true,
}: PagedVideosOptions<Video>): PagedVideos<Video> {
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreErrorMessage, setLoadMoreErrorMessage] = useState<string | null>(null);

  const isUsableCachedPage = useCallback(
    (value: unknown): value is VideosPage<Video> =>
      isValidPage(value) && value.videos.length > 0 && !hasOutdatedOlderPages(value, Date.now()),
    [isValidPage],
  );

  const { state, isRefreshing, isChecking, problem, refresh, updateLoadedValue } =
    useYoutubeResource(
      {
        entryName,
        maxAgeMilliseconds,
        // An empty first page is never taken from the cache: YouTube sometimes answers a full
        // channel's uploads with nothing (see channelVideosApi.ts), and a cached empty page hid
        // its videos for as long as the cache lasts. Asking again costs 2 quota units.
        isValidValue: isUsableCachedPage,
        fetchFreshValue: () => fetchPage(null),
        fallbackErrorMessage: i18n.t('errors.loadVideos'),
        freeCheck,
        prepareForCache: shortenPageDescriptionsForCache,
        mergeNewerValue: mergeNewerFirstPage,
        combineWithCachedEntry: keepCachedOlderPages,
        fitsInCache: fitsInVideoCache,
      },
      { isEnabled },
    );

  const nextPageToken = state.status === 'loaded' ? state.value.nextPageToken : null;

  const loadMore = useCallback(async () => {
    if (!nextPageToken || isLoadingMore) {
      return;
    }

    setIsLoadingMore(true);
    setLoadMoreErrorMessage(null);

    try {
      const nextPage = await fetchPage(nextPageToken);
      await updateLoadedValue(
        (loadedPages) => appendVideosPage(loadedPages, nextPage, Date.now()),
        { shouldCache: true },
      );
    } catch (error) {
      setLoadMoreErrorMessage(
        error instanceof YoutubeApiError ? error.message : i18n.t('errors.loadMoreVideos'),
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
    isChecking,
    problem,
    isLoadingMore,
    loadMoreErrorMessage,
    refresh: refreshFirstPage,
    loadMore,
  };
}

export type FilteredPagedVideosOptions = {
  /**
   * When fewer loaded videos than this pass the filter, more pages are loaded on their own,
   * so a filter that keeps few videos doesn't leave the list nearly empty.
   */
  minimumVisibleCount?: number;
  /** At most this many pages are loaded on their own (2 quota units each) per first page. */
  maxAutoLoadedPages?: number;
  /** Only a list on screen loads pages on its own. */
  isActive?: boolean;
};

const DEFAULT_MINIMUM_VISIBLE_COUNT = 0;
const DEFAULT_MAX_AUTO_LOADED_PAGES = 0;

/**
 * The same paged list showing only some of its loaded videos, such as only Shorts. Loading
 * more still fetches the next page of the full list. While pages are loaded to fill a list the
 * filter left empty, it shows as loading rather than empty. `filterVideos` must be stable.
 */
export function useFilteredPagedVideos<Video extends ChannelVideo>(
  pagedVideos: PagedVideos<Video>,
  filterVideos: (videos: readonly Video[]) => Video[],
  {
    minimumVisibleCount = DEFAULT_MINIMUM_VISIBLE_COUNT,
    maxAutoLoadedPages = DEFAULT_MAX_AUTO_LOADED_PAGES,
    isActive = true,
  }: FilteredPagedVideosOptions = {},
): PagedVideos<Video> {
  const { state, isLoadingMore, loadMoreErrorMessage, loadMore } = pagedVideos;

  // Filtering depends on the loaded videos only, so it isn't redone on unrelated renders.
  const filteredVideos = useMemo(
    () => (state.status === 'loaded' ? filterVideos(state.value.videos) : null),
    [filterVideos, state],
  );
  const shouldLoadMoreToFill = useAutoLoadToFill({
    firstVideoId: state.status === 'loaded' ? (state.value.videos[0]?.videoId ?? null) : null,
    canLoadMore:
      state.status === 'loaded' && state.value.nextPageToken !== null && !loadMoreErrorMessage,
    isMissingVideos: filteredVideos !== null && filteredVideos.length < minimumVisibleCount,
    isLoadingMore,
    isActive,
    maxAutoLoadedPages,
    loadMore,
  });

  const filteredState = useMemo<YoutubeResourceState<VideosPage<Video>>>(() => {
    if (state.status !== 'loaded' || filteredVideos === null) {
      return state;
    }

    return filteredVideos.length === 0 && shouldLoadMoreToFill
      ? { status: 'loading' }
      : { ...state, value: { ...state.value, videos: filteredVideos } };
  }, [filteredVideos, shouldLoadMoreToFill, state]);

  return { ...pagedVideos, state: filteredState };
}

type AutoLoadToFillOptions = {
  /** Identifies the first page; when it changes (a refresh), the page budget starts over. */
  firstVideoId: string | null;
  canLoadMore: boolean;
  isMissingVideos: boolean;
  isLoadingMore: boolean;
  isActive: boolean;
  maxAutoLoadedPages: number;
  loadMore: () => Promise<void>;
};

/** Loads the next page while a filtered list is short of videos, within a page budget. */
function useAutoLoadToFill({
  firstVideoId,
  canLoadMore,
  isMissingVideos,
  isLoadingMore,
  isActive,
  maxAutoLoadedPages,
  loadMore,
}: AutoLoadToFillOptions): boolean {
  const [autoLoadedPages, setAutoLoadedPages] = useState({ firstVideoId, count: 0 });
  const pagesLoadedForThisFirstPage =
    autoLoadedPages.firstVideoId === firstVideoId ? autoLoadedPages.count : 0;
  const shouldLoadMoreToFill =
    isActive && canLoadMore && isMissingVideos && pagesLoadedForThisFirstPage < maxAutoLoadedPages;

  useEffect(() => {
    if (shouldLoadMoreToFill && !isLoadingMore) {
      loadMore().finally(() =>
        setAutoLoadedPages((current) => ({
          firstVideoId,
          count: (current.firstVideoId === firstVideoId ? current.count : 0) + 1,
        })),
      );
    }
  }, [firstVideoId, isLoadingMore, loadMore, shouldLoadMoreToFill]);

  return shouldLoadMoreToFill || (isMissingVideos && isLoadingMore);
}

const NO_LOADED_VIDEOS: readonly never[] = [];

/** The videos loaded so far, or none while the list is loading or failed. */
export function getLoadedVideos<Video extends ChannelVideo>(
  pagedVideos: PagedVideos<Video>,
): readonly Video[] {
  const { state } = pagedVideos;
  return state.status === 'loaded' ? state.value.videos : NO_LOADED_VIDEOS;
}
