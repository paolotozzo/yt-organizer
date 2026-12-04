import type { ChannelVideo } from '@/features/videos/channelVideo';

import { classifyShort } from './shortsClassifier';

/**
 * Whether a video from the Data API is a Short. Those videos carry their length and shape, so
 * nothing needs looking up; a null length there means a live stream or premiere, never a Short.
 */
export function isDataApiVideoShort(video: ChannelVideo): boolean {
  return (
    classifyShort({
      title: video.title,
      description: video.description,
      durationSeconds: video.durationSeconds,
      isVerticalOrSquare: video.isVerticalOrSquare,
    }) === 'short'
  );
}

/** A channel page's Shorts tab: only its Shorts. */
export function keepOnlyShorts<Video extends ChannelVideo>(videos: readonly Video[]): Video[] {
  return videos.filter(isDataApiVideoShort);
}

/** A channel page's Videos tab: everything but its Shorts. */
export function keepOnlyLongerVideos<Video extends ChannelVideo>(videos: readonly Video[]): Video[] {
  return videos.filter((video) => !isDataApiVideoShort(video));
}
