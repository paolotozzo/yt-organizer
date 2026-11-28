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

export type WatchProgressLibrary = {
  progressByVideoId: Record<string, WatchProgress>;
};

/** Past this share of the video it counts as watched, so skipping end credits still counts. */
export const WATCHED_FRACTION = 0.9;

/** Resuming makes no sense this close to the start or the end, so playback starts over. */
export const MINIMUM_RESUME_SECONDS = 10;
export const RESUME_END_MARGIN_SECONDS = 15;

/** Oldest entries are dropped beyond this, so the stored value stays small. */
export const MAX_TRACKED_VIDEOS = 1_000;

export function createEmptyWatchProgressLibrary(): WatchProgressLibrary {
  return { progressByVideoId: {} };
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
  return {
    progressByVideoId: keepMostRecent({ ...library.progressByVideoId, [videoId]: progress }),
  };
}

function keepMostRecent(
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
