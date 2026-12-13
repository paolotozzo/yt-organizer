import { useCallback, useMemo } from 'react';

import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';
import { useChannelFeedVideos } from '@/features/topics/useChannelFeedVideos';
import {
  UNVERIFIED_CHANNEL_VIDEOS_MAX_AGE_MILLISECONDS,
  youtubeCacheEntryNames,
  youtubeCacheMaxAge,
} from '@/features/youtube/freshnessPolicy';
import type { CachedValueVerdict } from '@/features/youtube/youtubeResource';

import { isChannelVideosPage, type ChannelVideo, type ChannelVideosPage } from './channelVideo';
import { fetchChannelVideosPage } from './channelVideosApi';
import { usePagedVideos, type PagedVideos } from './usePagedVideos';
import { useVideoLengths } from './useVideoLengths';
import type { VideoLengthAndShape } from './videoLengthsApi';

const NO_IDS: readonly string[] = [];

/**
 * A channel's uploads, newest first. The pages loaded are cached, and the first is current for
 * `youtubeCacheMaxAge.channelVideos`; after that, the channel's free uploads feed is asked
 * first, and the API only when there is a new video. While the feed fails, the cached pages are
 * kept for up to a day rather than spending quota. When the API fails with nothing cached, e.g.
 * once the quota is used up, the feed's latest uploads show instead.
 */
export function useChannelVideos(
  channelId: string,
  getAccessToken: () => Promise<string>,
): PagedVideos<ChannelVideo> {
  const feedStore = useChannelFeedStore();
  const fetchPage = useCallback(
    async (pageToken: string | null) =>
      fetchChannelVideosPage(await getAccessToken(), channelId, pageToken),
    [channelId, getAccessToken],
  );

  const freeCheck = useMemo(
    () => ({
      check: async (cachedPage: ChannelVideosPage) =>
        compareNewestUpload(cachedPage, await feedStore.getFeedNow(channelId)),
      unverifiedMaxAgeMilliseconds: UNVERIFIED_CHANNEL_VIDEOS_MAX_AGE_MILLISECONDS,
      problemMessage: "Couldn't check for new videos.",
    }),
    [channelId, feedStore],
  );

  const pagedVideos = usePagedVideos({
    entryName: youtubeCacheEntryNames.channelVideos(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelVideos,
    isValidPage: isChannelVideosPage,
    fetchPage,
    freeCheck,
  });

  return useFeedWhenNothingLoaded(pagedVideos, channelId);
}

/**
 * The uploads list, or, when it failed with nothing to show, the channel's latest uploads from
 * its free feed (at most 15), marked as not refreshed. Their lengths and shapes come from those
 * looked up before, so the Videos and Shorts tabs can tell those Shorts apart.
 */
function useFeedWhenNothingLoaded(
  pagedVideos: PagedVideos<ChannelVideo>,
  channelId: string,
): PagedVideos<ChannelVideo> {
  const { state } = pagedVideos;
  const hasNothingLoaded = state.status === 'failed';
  const feed = useChannelFeedVideos(hasNothingLoaded ? [channelId] : NO_IDS);
  const feedVideos = hasNothingLoaded ? feed.videosByChannelId.get(channelId) : undefined;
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
      problem: {
        errorMessage: state.errorMessage,
        shownValueUpdatedAt: videosUpdatedAt,
      },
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
