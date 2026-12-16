import { useCallback, useMemo } from 'react';

import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';
import { useChannelFeedVideos } from '@/features/topics/useChannelFeedVideos';
import {
  UNVERIFIED_CHANNEL_VIDEOS_MAX_AGE_MILLISECONDS,
  youtubeCacheMaxAge,
} from '@/features/youtube/freshnessPolicy';
import type { CachedValueVerdict } from '@/features/youtube/youtubeResource';

import { isChannelVideosPage, type ChannelVideo, type ChannelVideosPage } from './channelVideo';
import { usePagedVideos, type PagedVideos } from './usePagedVideos';
import { useVideoLengths } from './useVideoLengths';
import type { VideoLengthAndShape } from './videoLengthsApi';
import { i18n } from '@/i18n/i18n';

const NO_IDS: readonly string[] = [];

type UploadsWithFeedOptions = {
  /** Cache entry of the pages. */
  entryName: string;
  /** Must be stable (wrapped in useCallback); null asks for the first page. */
  fetchPage: (pageToken: string | null) => Promise<ChannelVideosPage>;
  /**
   * The free feed listing the same videos: a channel id for all its uploads, or an upload
   * playlist id (see uploadsPlaylist.ts).
   */
  feedId: string;
  isEnabled?: boolean;
};

/**
 * Uploads that load page by page from the API, newest first. The pages loaded are cached, and
 * the first is current for `youtubeCacheMaxAge.channelVideos`; after that, the free feed is
 * asked first, and the API only when there is a new video. While the feed fails, the cached
 * pages are kept for up to a day rather than spending quota. When the API fails with nothing
 * cached, e.g. once the quota is used up, the feed's latest uploads show instead.
 */
export function useUploadsWithFeed({
  entryName,
  fetchPage,
  feedId,
  isEnabled = true,
}: UploadsWithFeedOptions): PagedVideos<ChannelVideo> {
  const feedStore = useChannelFeedStore();
  const freeCheck = useMemo(
    () => ({
      check: async (cachedPage: ChannelVideosPage) =>
        compareNewestUpload(cachedPage, await feedStore.getFeedNow(feedId)),
      unverifiedMaxAgeMilliseconds: UNVERIFIED_CHANNEL_VIDEOS_MAX_AGE_MILLISECONDS,
      problemMessage: i18n.t('errors.checkNewVideos'),
    }),
    [feedId, feedStore],
  );

  const pagedVideos = usePagedVideos({
    entryName,
    maxAgeMilliseconds: youtubeCacheMaxAge.channelVideos,
    isValidPage: isChannelVideosPage,
    fetchPage,
    freeCheck,
    isEnabled,
  });

  return useFeedWhenNothingLoaded(pagedVideos, feedId);
}

/**
 * Whether the feed's newest video is the one the cached page starts with. View counts and
 * live badges may be slightly old then; pull to refresh brings them up to date.
 */
function compareNewestUpload(
  cachedPage: ChannelVideosPage,
  feedVideos: readonly ChannelVideo[] | null,
): CachedValueVerdict {
  if (!feedVideos) {
    return 'unknown';
  }

  return feedVideos[0]?.videoId === cachedPage.videos[0]?.videoId ? 'current' : 'outdated';
}

/**
 * The uploads list, or, when it failed with nothing to show, the latest uploads from the free
 * feed (at most 15), marked as not refreshed. Their lengths and shapes come from those looked up
 * before, so Shorts among them can be told apart.
 */
function useFeedWhenNothingLoaded(
  pagedVideos: PagedVideos<ChannelVideo>,
  feedId: string,
): PagedVideos<ChannelVideo> {
  const { state } = pagedVideos;
  const hasNothingLoaded = state.status === 'failed';
  const feed = useChannelFeedVideos(hasNothingLoaded ? [feedId] : NO_IDS);
  const feedVideos = hasNothingLoaded ? feed.videosByChannelId.get(feedId) : undefined;
  const feedVideoIds = useMemo(
    () => (feedVideos ?? []).map((video) => video.videoId),
    [feedVideos],
  );
  const { lengthsByVideoId } = useVideoLengths(feedVideoIds);
  const { refresh: refreshUploads } = pagedVideos;
  const { refresh: refreshFeed, videosUpdatedAt } = feed;
  // Try again asks the free feed too, which may answer while the API can't.
  const refreshUploadsAndFeed = useCallback(async () => {
    await Promise.all([refreshUploads(), refreshFeed()]);
  }, [refreshFeed, refreshUploads]);

  return useMemo(() => {
    if (state.status !== 'failed') {
      return pagedVideos;
    }

    if (!feedVideos || feedVideos.length === 0 || videosUpdatedAt === null) {
      return { ...pagedVideos, refresh: refreshUploadsAndFeed };
    }

    return {
      ...pagedVideos,
      refresh: refreshUploadsAndFeed,
      state: {
        status: 'loaded',
        value: {
          videos: feedVideos.map((video) =>
            withKnownLengthAndShape(video, lengthsByVideoId.get(video.videoId)),
          ),
          nextPageToken: null,
        },
      },
      problem: { errorMessage: state.errorMessage, shownValueUpdatedAt: videosUpdatedAt },
    };
  }, [feedVideos, lengthsByVideoId, pagedVideos, refreshUploadsAndFeed, state, videosUpdatedAt]);
}

/**
 * A feed video with the length and shape looked up before, if any. Without them it counts as a
 * longer video, as the feed gives neither.
 */
function withKnownLengthAndShape(
  video: ChannelVideo,
  lengthAndShape: VideoLengthAndShape | undefined,
): ChannelVideo {
  return lengthAndShape
    ? {
        ...video,
        durationSeconds: lengthAndShape.durationSeconds,
        isVerticalOrSquare: lengthAndShape.isVerticalOrSquare,
      }
    : video;
}
