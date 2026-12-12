import type { ShortsVerdict } from '@/features/shorts/shortsClassifier';
import type { ChannelVideo } from '@/features/videos/channelVideo';

import type { ChannelVideosByChannelId } from './channelFeedStore';

/** A video in a topic's feed, which mixes the uploads of all the topic's channels. */
export type TopicVideo = ChannelVideo & { channelId: string };

/** Uploads newer than this count as recent on the Topics list. */
export const RECENT_UPLOAD_AGE_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;

/**
 * The uploads of the given channels merged into one list, newest first. A video listed by
 * two channels' feeds (a collaboration) appears once, under the first channel given.
 */
export function mergeChannelVideos(
  channelIds: readonly string[],
  videosByChannelId: ChannelVideosByChannelId,
): TopicVideo[] {
  const videosById = new Map<string, TopicVideo>();

  for (const channelId of channelIds) {
    for (const video of videosByChannelId.get(channelId) ?? []) {
      if (!videosById.has(video.videoId)) {
        videosById.set(video.videoId, { ...video, channelId });
      }
    }
  }

  return [...videosById.values()].sort((first, second) => second.publishedAt - first.publishedAt);
}

export type TopicFeedFilter = {
  /** Only this channel's videos, or every channel's when null. */
  channelId: string | null;
  hideWatched: boolean;
};

/** The feed narrowed to one channel and/or to videos the user hasn't watched yet. */
export function filterTopicFeed(
  videos: readonly TopicVideo[],
  filter: TopicFeedFilter,
  isWatched: (videoId: string) => boolean,
): TopicVideo[] {
  return videos.filter(
    (video) =>
      (filter.channelId === null || video.channelId === filter.channelId) &&
      !(filter.hideWatched && isWatched(video.videoId)),
  );
}

/** How many uploads from the last week the user hasn't watched. */
export function countRecentUnwatched(
  videos: readonly TopicVideo[],
  now: number,
  isWatched: (videoId: string) => boolean,
): number {
  return videos.filter(
    (video) =>
      now - video.publishedAt <= RECENT_UPLOAD_AGE_MILLISECONDS && !isWatched(video.videoId),
  ).length;
}

/**
 * The video whose thumbnail stands for a topic: the newest in its feed that isn't a Short. One
 * that can't be told apart yet only counts when the feed has no regular video, and not while
 * `isCheckingLengths`, so a Short never stands in for a moment.
 */
export function findTopicCoverVideo(
  videos: readonly TopicVideo[],
  classifyVideo: (video: TopicVideo) => ShortsVerdict,
  isCheckingLengths: boolean,
): TopicVideo | null {
  const findNewest = (verdict: ShortsVerdict) =>
    videos.find((video) => classifyVideo(video) === verdict) ?? null;

  return findNewest('regular') ?? (isCheckingLengths ? null : findNewest('unknown'));
}
