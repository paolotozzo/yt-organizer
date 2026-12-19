/** A video uploaded by a channel, with what the video list shows about it. */
export type ChannelVideo = {
  videoId: string;
  title: string;
  thumbnailUrl: string | null;
  /** Publish time in epoch milliseconds. */
  publishedAt: number;
  /** Null for live streams and premieres, which have no fixed length yet. */
  durationSeconds: number | null;
  /** Null when the channel hides its view counts. */
  viewCount: number | null;
  liveStatus: "none" | "live" | "upcoming";
  /**
   * The fields below come with the same videos.list call at no extra quota cost. They are
   * optional because videos cached or saved before they were added don't have them.
   */
  description?: string;
  /**
   * True when `description` was shortened to keep the on-device cache small; the player
   * fetches the full text, which holds the chapters.
   */
  isDescriptionTruncated?: boolean;
  /** Null when the channel hides its like count. */
  likeCount?: number | null;
  /** Null when comments are turned off. */
  commentCount?: number | null;
  /** False when the uploader doesn't allow playing the video outside YouTube. */
  isEmbeddable?: boolean;
  /** Whether the picture is vertical or square, as Shorts are; null when YouTube didn't say. */
  isVerticalOrSquare?: boolean | null;
  /**
   * True when a free uploads feed links the video to YouTube's Shorts player. Absent for videos
   * from the Data API and from feeds cached before this was read.
   */
  isLinkedAsShort?: boolean;
  /** True when the uploader marked the video Made for Kids; the player embeds it without tracking. */
  isMadeForKids?: boolean;
};

/** A video of a playlist, which may come from any channel, with its uploader. */
export type PlaylistVideo = ChannelVideo & {
  channelId: string;
  channelTitle: string;
};

/** One page of a video list, in its order, plus the token for the next page. */
export type VideosPage<Video extends ChannelVideo = ChannelVideo> = {
  videos: Video[];
  nextPageToken: string | null;
  /**
   * When the oldest of the videos after the first page were fetched, in epoch milliseconds;
   * absent while only the first page is loaded. Their copy may be kept 30 days at most (see
   * apiDataRetention.ts), however often the first page is refreshed.
   */
  olderPagesFetchedAt?: number;
};

/** One page of a channel's uploads, newest first. */
export type ChannelVideosPage = VideosPage<ChannelVideo>;

export type PlaylistVideosPage = VideosPage<PlaylistVideo>;

/** The video's YouTube link, optionally starting at a moment (YouTube's `t` parameter). */
export function buildVideoUrl(videoId: string, startSeconds = 0): string {
  const videoUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const wholeSeconds = Math.floor(startSeconds);

  return wholeSeconds > 0 ? `${videoUrl}&t=${wholeSeconds}s` : videoUrl;
}

/** Checks data read back from the cache before trusting it as a page of videos. */
export function isChannelVideosPage(
  value: unknown,
): value is ChannelVideosPage {
  return isVideosPage(value, isChannelVideo);
}

/** Checks data read back from the cache before trusting it as a page of playlist videos. */
export function isPlaylistVideosPage(
  value: unknown,
): value is PlaylistVideosPage {
  return isVideosPage(value, isPlaylistVideo);
}

function isVideosPage<Video extends ChannelVideo>(
  value: unknown,
  isVideo: (candidate: unknown) => candidate is Video,
): value is VideosPage<Video> {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    Array.isArray(candidate.videos) &&
    candidate.videos.every(isVideo) &&
    (candidate.nextPageToken === null ||
      typeof candidate.nextPageToken === "string") &&
    (candidate.olderPagesFetchedAt === undefined ||
      typeof candidate.olderPagesFetchedAt === "number")
  );
}

function isPlaylistVideo(value: unknown): value is PlaylistVideo {
  if (!isChannelVideo(value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.channelId === "string" &&
    typeof candidate.channelTitle === "string"
  );
}

export function isChannelVideo(value: unknown): value is ChannelVideo {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.videoId === "string" &&
    typeof candidate.title === "string" &&
    (candidate.thumbnailUrl === null ||
      typeof candidate.thumbnailUrl === "string") &&
    typeof candidate.publishedAt === "number" &&
    (candidate.durationSeconds === null ||
      typeof candidate.durationSeconds === "number") &&
    (candidate.viewCount === null || typeof candidate.viewCount === "number") &&
    (candidate.liveStatus === "none" ||
      candidate.liveStatus === "live" ||
      candidate.liveStatus === "upcoming") &&
    isOptional(candidate.description, isString) &&
    isOptional(candidate.isDescriptionTruncated, isBoolean) &&
    isOptional(candidate.likeCount, isNullableNumber) &&
    isOptional(candidate.commentCount, isNullableNumber) &&
    isOptional(candidate.isEmbeddable, isBoolean) &&
    isOptional(candidate.isVerticalOrSquare, isNullableBoolean) &&
    isOptional(candidate.isMadeForKids, isBoolean)
  );
}

function isOptional(
  value: unknown,
  isExpectedType: (value: unknown) => boolean,
): boolean {
  return value === undefined || isExpectedType(value);
}

function isString(value: unknown): boolean {
  return typeof value === "string";
}

function isNullableNumber(value: unknown): boolean {
  return value === null || typeof value === "number";
}

function isBoolean(value: unknown): boolean {
  return typeof value === "boolean";
}

function isNullableBoolean(value: unknown): boolean {
  return value === null || typeof value === "boolean";
}
