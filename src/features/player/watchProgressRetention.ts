import type { CurrentVideoDetails } from '@/features/videos/currentVideoDetailsApi';
import { isApiDataDueForRefresh, isApiDataExpired } from '@/features/youtube/apiDataRetention';

import {
  CONTINUE_WATCHING_MAX_AGE_MILLISECONDS,
  keepMostRecent,
  keepRemovalsOfTrackedVideos,
  toWatchedVideoDetails,
  type WatchedVideoDetails,
  type WatchProgressLibrary,
} from './watchProgress';

/**
 * How watch progress follows YouTube's 30-day limit on stored API data (see
 * apiDataRetention.ts): the details shown in "Continue watching" are fetched again after 25
 * days and dropped after 30. Where the person stopped is their own data and stays.
 */

/** Videos whose remembered details are 25 days old or more. */
export function findWatchedVideoIdsToRefresh(library: WatchProgressLibrary, now: number): string[] {
  return Object.values(library.videoDetailsById)
    .filter((details) => isApiDataDueForRefresh(details.fetchedAt, now))
    .map((details) => details.videoId);
}

/**
 * Applies a refresh of `requestedVideoIds`: those YouTube described get its current details,
 * and the details of those it left out, which are private or deleted, are dropped.
 */
export function applyRefreshedWatchedVideoDetails(
  library: WatchProgressLibrary,
  currentDetailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>,
  requestedVideoIds: readonly string[],
  now: number,
): WatchProgressLibrary {
  const videoDetailsById: Record<string, WatchedVideoDetails> = { ...library.videoDetailsById };

  for (const videoId of requestedVideoIds) {
    const currentDetails = currentDetailsByVideoId.get(videoId);

    if (currentDetails && videoId in videoDetailsById) {
      videoDetailsById[videoId] = toWatchedVideoDetails(currentDetails, now);
    } else {
      delete videoDetailsById[videoId];
    }
  }

  return { ...library, videoDetailsById };
}

/**
 * Drops details older than 30 days and keeps only the most recently played videos, so the
 * record never grows past its limit, even when it was stored by an older version.
 */
export function expireWatchedVideoDetails(
  library: WatchProgressLibrary,
  now: number,
): WatchProgressLibrary {
  const progressByVideoId = keepMostRecent(library.progressByVideoId);
  // Details of a video opened but not played yet have no progress; they stay unless expired.
  const isStillTracked = (videoId: string) =>
    videoId in progressByVideoId || !(videoId in library.progressByVideoId);
  const videoDetailsById = Object.fromEntries(
    Object.entries(library.videoDetailsById).filter(
      ([videoId, details]) => isStillTracked(videoId) && !isApiDataExpired(details.fetchedAt, now),
    ),
  );
  const isUnchanged =
    progressByVideoId === library.progressByVideoId &&
    Object.keys(videoDetailsById).length === Object.keys(library.videoDetailsById).length;

  if (isUnchanged) {
    return library;
  }

  return {
    progressByVideoId,
    videoDetailsById,
    removedFromContinueWatchingAt: keepRemovalsOfTrackedVideos(
      library.removedFromContinueWatchingAt,
      progressByVideoId,
    ),
  };
}

/**
 * Videos "Continue watching" would show but can't, as this device has no details of them: they
 * were played on another device. Watched, old and removed videos aren't shown, so they need none.
 */
export function findWatchedVideoIdsMissingDetails(
  library: WatchProgressLibrary,
  now: number,
): string[] {
  return Object.entries(library.progressByVideoId)
    .filter(
      ([videoId, progress]) =>
        !(videoId in library.videoDetailsById) &&
        progress.positionSeconds > 0 &&
        progress.watchedAt === null &&
        now - progress.updatedAt <= CONTINUE_WATCHING_MAX_AGE_MILLISECONDS,
    )
    .map(([videoId]) => videoId);
}

/** Adds YouTube's details of videos that have progress here but no details yet. */
export function addMissingWatchedVideoDetails(
  library: WatchProgressLibrary,
  detailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>,
  now: number,
): WatchProgressLibrary {
  const addedDetails = [...detailsByVideoId]
    .filter(
      ([videoId]) => videoId in library.progressByVideoId && !(videoId in library.videoDetailsById),
    )
    .map(([videoId, details]) => [videoId, toWatchedVideoDetails(details, now)] as const);

  if (addedDetails.length === 0) {
    return library;
  }

  return {
    ...library,
    videoDetailsById: { ...library.videoDetailsById, ...Object.fromEntries(addedDetails) },
  };
}
