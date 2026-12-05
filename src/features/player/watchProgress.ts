import type { QueuedVideo } from './WatchQueueProvider';

/**
 * Pure functions for how far the user got in each video, kept on the device. YouTube's API
 * doesn't share watch history, so this is the app's own record, filled in by the player.
 * Every function returns a new library and never mutates its input, so they fit a reducer.
 */

export type WatchProgress = {
  /** Where playback was last seen, in seconds. */
  positionSeconds: number;
  /** The video's length as the player reported it, in seconds. */
  durationSeconds: number;
  /** When the video counted as watched, in epoch milliseconds, or null if not yet. */
  watchedAt: number | null;
  /** When this entry last changed, in epoch milliseconds. */
  updatedAt: number;
};

/** What the app shows about a played video, kept so "Continue watching" needs no request. */
export type WatchedVideoDetails = Omit<
  QueuedVideo,
  'description' | 'isDescriptionTruncated' | 'likeCount' | 'commentCount'
> & {
  /**
   * When these details were fetched from YouTube, in epoch milliseconds. They are fetched
   * again after 25 days and dropped after 30 (see apiDataRetention.ts); the progress stays.
   */
  fetchedAt: number;
};

export type WatchProgressLibrary = {
  progressByVideoId: Record<string, WatchProgress>;
  /** Details of the videos opened in the player; only kept for videos that have progress. */
  videoDetailsById: Record<string, WatchedVideoDetails>;
  /**
   * Videos the user removed from "Continue watching", with when. Playing one again after
   * that brings it back, so only the dismissal time is kept, not a permanent block.
   */
  removedFromContinueWatchingAt: Record<string, number>;
};

/** Past this share of the video it counts as watched, so skipping end credits still counts. */
export const WATCHED_FRACTION = 0.9;

/** Resuming makes no sense this close to the start or the end, so playback starts over. */
export const MINIMUM_RESUME_SECONDS = 10;
export const RESUME_END_MARGIN_SECONDS = 15;

/** Started videos not played for this long leave "Continue watching" on their own. */
export const CONTINUE_WATCHING_MAX_AGE_MILLISECONDS = 30 * 24 * 60 * 60 * 1000;

/**
 * Oldest entries are dropped beyond this, so the stored value stays small and few details
 * need refreshing. It covers the recent uploads a person watches across their topics.
 */
export const MAX_TRACKED_VIDEOS = 200;

export function createEmptyWatchProgressLibrary(): WatchProgressLibrary {
  return { progressByVideoId: {}, videoDetailsById: {}, removedFromContinueWatchingAt: {} };
}

/**
 * Remembers what the player shows about a video, without its long text fields, so the
 * stored record stays small. Details of videos without progress are dropped meanwhile.
 */
export function rememberVideoDetails(
  library: WatchProgressLibrary,
  video: QueuedVideo,
  now: number,
): WatchProgressLibrary {
  return {
    ...library,
    videoDetailsById: keepDetailsOfTrackedVideos(
      { ...library.videoDetailsById, [video.videoId]: toWatchedVideoDetails(video, now) },
      library.progressByVideoId,
      video.videoId,
    ),
  };
}

/** The details worth keeping of a video the player shows, which were fetched just now. */
export function toWatchedVideoDetails(
  video: Omit<QueuedVideo, 'description'>,
  fetchedAt: number,
): WatchedVideoDetails {
  return {
    videoId: video.videoId,
    title: video.title,
    thumbnailUrl: video.thumbnailUrl,
    publishedAt: video.publishedAt,
    durationSeconds: video.durationSeconds,
    viewCount: video.viewCount,
    liveStatus: video.liveStatus,
    ...(video.isEmbeddable === undefined ? {} : { isEmbeddable: video.isEmbeddable }),
    ...(video.isMadeForKids === undefined ? {} : { isMadeForKids: video.isMadeForKids }),
    channelId: video.channelId,
    channelTitle: video.channelTitle,
    channelThumbnailUrl: video.channelThumbnailUrl,
    fetchedAt,
  };
}

export type UnfinishedVideo = {
  video: WatchedVideoDetails;
  progress: WatchProgress;
};

/**
 * Videos the user started and didn't finish, most recently played first. Left out: videos
 * not played in the last 30 days, videos the user removed and hasn't played since, and
 * videos played before their details were remembered, which can't be shown.
 */
export function listUnfinishedVideos(
  library: WatchProgressLibrary,
  now: number,
): UnfinishedVideo[] {
  return Object.entries(library.progressByVideoId)
    .filter(
      ([videoId, progress]) =>
        progress.positionSeconds > 0 &&
        !isVideoWatched(progress) &&
        now - progress.updatedAt <= CONTINUE_WATCHING_MAX_AGE_MILLISECONDS &&
        !isRemovedSinceLastPlay(library, videoId, progress),
    )
    .sort(([, first], [, second]) => second.updatedAt - first.updatedAt)
    .flatMap(([videoId, progress]) => {
      const video = library.videoDetailsById[videoId];
      return video ? [{ video, progress }] : [];
    });
}

/** Takes a video off "Continue watching" until it is played again; its position is kept. */
export function removeFromContinueWatching(
  library: WatchProgressLibrary,
  videoId: string,
  now: number,
): WatchProgressLibrary {
  return {
    ...library,
    removedFromContinueWatchingAt: {
      ...library.removedFromContinueWatchingAt,
      [videoId]: now,
    },
  };
}

function isRemovedSinceLastPlay(
  library: WatchProgressLibrary,
  videoId: string,
  progress: WatchProgress,
): boolean {
  const removedAt = library.removedFromContinueWatchingAt[videoId];
  return removedAt !== undefined && removedAt >= progress.updatedAt;
}

/**
 * Records where the user is in a video. Once watched, a video stays watched even if it is
 * rewatched from the start, but its position keeps updating so it can be resumed.
 */
export function recordWatchPosition(
  library: WatchProgressLibrary,
  videoId: string,
  positionSeconds: number,
  durationSeconds: number,
  now: number,
): WatchProgressLibrary {
  if (!isValidPlaybackTime(positionSeconds) || !isValidPlaybackTime(durationSeconds)) {
    return library;
  }

  const previousProgress = library.progressByVideoId[videoId];
  const hasReachedEnd =
    durationSeconds > 0 && positionSeconds >= durationSeconds * WATCHED_FRACTION;
  const watchedAt = previousProgress?.watchedAt ?? (hasReachedEnd ? now : null);

  return storeProgress(library, videoId, {
    positionSeconds,
    durationSeconds,
    watchedAt,
    updatedAt: now,
  });
}

/** Marks a video watched when playback reaches its end, wherever the last report was. */
export function markVideoWatched(
  library: WatchProgressLibrary,
  videoId: string,
  now: number,
): WatchProgressLibrary {
  const previousProgress = library.progressByVideoId[videoId];

  return storeProgress(library, videoId, {
    positionSeconds: previousProgress?.durationSeconds ?? 0,
    durationSeconds: previousProgress?.durationSeconds ?? 0,
    watchedAt: previousProgress?.watchedAt ?? now,
    updatedAt: now,
  });
}

export function isVideoWatched(progress: WatchProgress | undefined): boolean {
  return progress?.watchedAt != null;
}

/** Where to start playing: the last position, or 0 near the start, near the end or unknown. */
export function getResumePositionSeconds(progress: WatchProgress | undefined): number {
  if (!progress) {
    return 0;
  }

  const { positionSeconds, durationSeconds } = progress;
  const isNearStart = positionSeconds < MINIMUM_RESUME_SECONDS;
  const isNearEnd = positionSeconds > durationSeconds - RESUME_END_MARGIN_SECONDS;

  return isNearStart || isNearEnd ? 0 : Math.floor(positionSeconds);
}

/** How much of the video was seen, from 0 to 1, for a progress bar. Watched videos are full. */
export function getWatchedFraction(progress: WatchProgress | undefined): number {
  if (!progress) {
    return 0;
  }

  if (isVideoWatched(progress)) {
    return 1;
  }

  if (progress.durationSeconds <= 0) {
    return 0;
  }

  return Math.min(1, progress.positionSeconds / progress.durationSeconds);
}

function storeProgress(
  library: WatchProgressLibrary,
  videoId: string,
  progress: WatchProgress,
): WatchProgressLibrary {
  const progressByVideoId = keepMostRecent({ ...library.progressByVideoId, [videoId]: progress });

  return {
    progressByVideoId,
    videoDetailsById: keepDetailsOfTrackedVideos(library.videoDetailsById, progressByVideoId),
    removedFromContinueWatchingAt: keepRemovalsOfTrackedVideos(
      library.removedFromContinueWatchingAt,
      progressByVideoId,
    ),
  };
}

/** Details only for videos with progress, plus the one just opened, which has none yet. */
function keepDetailsOfTrackedVideos(
  videoDetailsById: Record<string, WatchedVideoDetails>,
  progressByVideoId: Record<string, WatchProgress>,
  openedVideoId?: string,
): Record<string, WatchedVideoDetails> {
  return Object.fromEntries(
    Object.entries(videoDetailsById).filter(
      ([videoId]) => videoId === openedVideoId || videoId in progressByVideoId,
    ),
  );
}

/** Removals only matter while the video has progress, and lapse once it is played again. */
export function keepRemovalsOfTrackedVideos(
  removedAtByVideoId: Record<string, number>,
  progressByVideoId: Record<string, WatchProgress>,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(removedAtByVideoId).filter(([videoId, removedAt]) => {
      const progress = progressByVideoId[videoId];
      return progress !== undefined && removedAt >= progress.updatedAt;
    }),
  );
}

/** The most recently played entries, up to MAX_TRACKED_VIDEOS; the same object when under. */
export function keepMostRecent(
  progressByVideoId: Record<string, WatchProgress>,
): Record<string, WatchProgress> {
  const entries = Object.entries(progressByVideoId);

  if (entries.length <= MAX_TRACKED_VIDEOS) {
    return progressByVideoId;
  }

  const mostRecentEntries = entries
    .sort(([, first], [, second]) => second.updatedAt - first.updatedAt)
    .slice(0, MAX_TRACKED_VIDEOS);

  return Object.fromEntries(mostRecentEntries);
}

function isValidPlaybackTime(seconds: number): boolean {
  return Number.isFinite(seconds) && seconds >= 0;
}
