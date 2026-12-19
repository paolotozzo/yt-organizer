import type { ChannelVideosByChannelId } from "@/features/topics/channelFeedStore";
import type { ChannelVideo } from "@/features/videos/channelVideo";
import { getLongVideosPlaylistId } from "@/features/youtube/uploadsPlaylist";

/**
 * A channel's free feed only holds its 15 newest uploads. When most of them are Shorts, hiding
 * Shorts leaves next to nothing of that channel, even though it has plenty of regular videos.
 * Such a channel's long-video playlist (see uploadsPlaylist.ts) has its own free feed, with the
 * 15 newest videos that aren't Shorts.
 */
export function findShortsHeavyChannelIds(
  channelIds: readonly string[],
  videosByChannelId: ChannelVideosByChannelId,
): string[] {
  return channelIds.filter((channelId) => {
    const videos = videosByChannelId.get(channelId) ?? [];
    const shortsCount = videos.filter((video) => video.isLinkedAsShort).length;
    return shortsCount * 2 > videos.length;
  });
}

/** The long-video feed of each channel that has one, keyed by channel id. */
export function mapLongVideoFeedIds(
  channelIds: readonly string[],
): Map<string, string> {
  const feedIdByChannelId = new Map<string, string>();

  for (const channelId of channelIds) {
    const feedId = getLongVideosPlaylistId(channelId);

    if (feedId) {
      feedIdByChannelId.set(channelId, feedId);
    }
  }

  return feedIdByChannelId;
}

/**
 * Each channel's uploads with the videos of its long-video feed added, newest first and each
 * video once. Channels without a long-video feed keep their own list as it is.
 */
export function addLongVideos(
  videosByChannelId: ChannelVideosByChannelId,
  longVideoFeedIdByChannelId: ReadonlyMap<string, string>,
  videosByFeedId: ChannelVideosByChannelId,
): ChannelVideosByChannelId {
  if (longVideoFeedIdByChannelId.size === 0) {
    return videosByChannelId;
  }

  const combined = new Map(videosByChannelId);

  for (const [channelId, feedId] of longVideoFeedIdByChannelId) {
    const longVideos = videosByFeedId.get(feedId);

    if (longVideos && longVideos.length > 0) {
      combined.set(
        channelId,
        mergeNewestFirst(videosByChannelId.get(channelId) ?? [], longVideos),
      );
    }
  }

  return combined;
}

function mergeNewestFirst(
  uploads: readonly ChannelVideo[],
  longVideos: readonly ChannelVideo[],
): ChannelVideo[] {
  const videosById = new Map<string, ChannelVideo>();

  for (const video of [...uploads, ...longVideos]) {
    if (!videosById.has(video.videoId)) {
      videosById.set(video.videoId, video);
    }
  }

  return [...videosById.values()].sort(
    (first, second) => second.publishedAt - first.publishedAt,
  );
}
