import { useMemo } from "react";

import { useWatchProgress } from "@/features/player/WatchProgressProvider";
import { isVideoWatched } from "@/features/player/watchProgress";
import type { QueuedVideo } from "@/features/player/WatchQueueProvider";
import { useShortsFilter } from "@/features/shorts/useShortsFilter";
import { useWithLongVideoFeeds } from "@/features/shorts/useWithLongVideoFeeds";
import type { SubscribedChannel } from "@/features/subscriptions/subscribedChannel";
import {
  countRecentUnwatched,
  mergeChannelVideos,
} from "@/features/topics/topicFeed";
import {
  useChannelFeedVideos,
  type ChannelFeedVideos,
} from "@/features/topics/useChannelFeedVideos";
import type { ChannelVideo } from "@/features/videos/channelVideo";

/** Enough for a few screens of the two-column grid; older videos are a channel page away. */
const MAX_LATEST_UPLOADS = 30;

export type TvLatestUploads = {
  videos: QueuedVideo[];
  /** Uploads from the last week the user hasn't watched. */
  newThisWeekCount: number;
  /** How the feeds of the channels asked for are doing. */
  feeds: ChannelFeedVideos;
  /** True while Hide Shorts holds back videos whose length is still being looked up. */
  isCheckingLengths: boolean;
};

/**
 * The channel browser's "New in topics" row: the given channels' uploads from their free RSS
 * feeds, merged newest first, without Shorts when Hide Shorts is on, as on the Topics tab.
 */
export function useLatestUploads(
  channelIds: readonly string[],
  channelsById: ReadonlyMap<string, SubscribedChannel>,
  now: number,
): TvLatestUploads {
  const { getProgress } = useWatchProgress();
  const feeds = useChannelFeedVideos(channelIds);
  const videosByChannelId = useWithLongVideoFeeds(
    channelIds,
    feeds.videosByChannelId,
  );
  const mergedVideos = useMemo(
    () => mergeChannelVideos(channelIds, videosByChannelId),
    [channelIds, videosByChannelId],
  );
  const { withoutShorts, isCheckingLengths } = useShortsFilter(mergedVideos);

  const { videos, newThisWeekCount } = useMemo(() => {
    const shownVideos = withoutShorts(mergedVideos);
    const isWatched = (videoId: string) => isVideoWatched(getProgress(videoId));

    return {
      videos: shownVideos
        .slice(0, MAX_LATEST_UPLOADS)
        .map((video) =>
          toQueuedVideo(
            video,
            channelsById.get(video.channelId),
            video.channelId,
          ),
        ),
      newThisWeekCount: countRecentUnwatched(shownVideos, now, isWatched),
    };
  }, [channelsById, getProgress, mergedVideos, now, withoutShorts]);

  return {
    videos,
    newThisWeekCount,
    feeds,
    isCheckingLengths,
  };
}

function toQueuedVideo(
  video: ChannelVideo,
  channel: SubscribedChannel | undefined,
  channelId: string,
): QueuedVideo {
  return {
    ...video,
    channelId,
    channelTitle: channel?.title ?? "",
    channelThumbnailUrl: channel?.thumbnailUrl ?? null,
  };
}
