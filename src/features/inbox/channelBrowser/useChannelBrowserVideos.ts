import { useMemo } from 'react';

import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { isVideoWatched } from '@/features/player/watchProgress';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { useShortsFilter } from '@/features/shorts/useShortsFilter';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { mergeChannelVideos, summarizeTopicFeed } from '@/features/topics/topicFeed';
import {
  useChannelFeedVideos,
  type FeedCheckProgress,
} from '@/features/topics/useChannelFeedVideos';
import type { ChannelVideo } from '@/features/videos/channelVideo';

/** Enough for a few screens of the two-column grid; older videos are a channel page away. */
const MAX_LATEST_UPLOADS = 30;

const NO_CHANNEL_IDS: readonly string[] = [];
const NO_VIDEOS: readonly ChannelVideo[] = [];

export type TvLatestUploads = {
  videos: QueuedVideo[];
  /** Uploads from the last week the user hasn't watched. */
  newThisWeekCount: number;
  /** False until the cached feeds of the channels asked for have been read. */
  hasReadCache: boolean;
  checkProgress: FeedCheckProgress | null;
  /** Channels whose last check failed, so their newest uploads may be missing. */
  uncheckedChannelCount: number;
  /** True while Hide Shorts holds back videos whose length is still being looked up. */
  isCheckingLengths: boolean;
};

/**
 * The Home's "Latest uploads" row: the given channels' uploads from their free RSS feeds, merged
 * newest first, without Shorts when Hide Shorts is on, as on the Topics tab.
 */
export function useLatestUploads(
  userId: string,
  channelIds: readonly string[],
  channelsById: ReadonlyMap<string, SubscribedChannel>,
  now: number,
): TvLatestUploads {
  const { getProgress } = useWatchProgress();
  const feeds = useChannelFeedVideos(channelIds);
  const { videosByChannelId } = feeds;
  const mergedVideos = useMemo(
    () => mergeChannelVideos(channelIds, videosByChannelId),
    [channelIds, videosByChannelId],
  );
  const { withoutShorts, isCheckingLengths } = useShortsFilter(userId, mergedVideos);

  const { videos, newThisWeekCount } = useMemo(() => {
    const shownVideos = withoutShorts(mergedVideos);
    const isWatched = (videoId: string) => isVideoWatched(getProgress(videoId));

    return {
      videos: shownVideos
        .slice(0, MAX_LATEST_UPLOADS)
        .map((video) => toQueuedVideo(video, channelsById.get(video.channelId), video.channelId)),
      newThisWeekCount: summarizeTopicFeed(shownVideos, now, isWatched).recentUnwatchedCount,
    };
  }, [channelsById, getProgress, mergedVideos, now, withoutShorts]);

  return {
    videos,
    newThisWeekCount,
    hasReadCache: feeds.hasReadRequestedChannels,
    checkProgress: feeds.checkProgress,
    uncheckedChannelCount: feeds.uncheckedChannelCount,
    isCheckingLengths,
  };
}

export type TvChannelPreview =
  { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; videos: QueuedVideo[] };

/**
 * A channel's newest uploads for the Home's preview, from its free RSS feed: cached feeds show at
 * once, and only a feed older than an hour is read again. Nothing is looked up from the Data API,
 * so browsing channels costs no quota; Hide Shorts therefore works from titles and descriptions
 * here, and the channel page has the exact split.
 */
export function useChannelPreview(
  userId: string,
  channel: SubscribedChannel | null,
): TvChannelPreview {
  const channelId = channel?.channelId ?? null;
  const channelIds = useMemo(() => (channelId ? [channelId] : NO_CHANNEL_IDS), [channelId]);
  const feeds = useChannelFeedVideos(channelIds);
  // No videos are passed, so no lengths are looked up (see above).
  const { withoutShorts } = useShortsFilter(userId, NO_VIDEOS);
  const feedVideos =
    channelId && feeds.hasReadRequestedChannels
      ? feeds.videosByChannelId.get(channelId)
      : undefined;
  const hasFeedFailed =
    feeds.hasReadRequestedChannels &&
    feeds.checkProgress === null &&
    feeds.unavailableChannelCount > 0;

  return useMemo<TvChannelPreview>(() => {
    if (!channel || !feedVideos) {
      return channel && hasFeedFailed ? { status: 'failed' } : { status: 'loading' };
    }

    return {
      status: 'loaded',
      videos: withoutShorts(feedVideos).map((video) =>
        toQueuedVideo(video, channel, channel.channelId),
      ),
    };
  }, [channel, feedVideos, hasFeedFailed, withoutShorts]);
}

function toQueuedVideo(
  video: ChannelVideo,
  channel: SubscribedChannel | undefined,
  channelId: string,
): QueuedVideo {
  return {
    ...video,
    channelId,
    channelTitle: channel?.title ?? '',
    channelThumbnailUrl: channel?.thumbnailUrl ?? null,
  };
}
