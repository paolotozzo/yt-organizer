import {
  isCloudMap,
  readNullableNumber,
  readNumber,
  type CloudDocument,
  type CloudValue,
} from '@/features/sync/cloudDocument';
import { CLOUD_DOCUMENT_IDS, type CloudSyncAdapter } from '@/features/sync/cloudSyncAdapter';

import {
  keepMostRecent,
  keepRemovalsOfTrackedVideos,
  type WatchProgress,
  type WatchProgressLibrary,
} from './watchProgress';

/**
 * Watch progress in the cloud: where the person stopped in each video, keyed by video id, so a
 * video paused on the phone resumes there on the TV. The videos' details stay on each device,
 * which fetches them for "Continue watching" (see WatchProgressProvider).
 *
 *   { videos: { [videoId]: { positionSeconds, durationSeconds, watchedAt, updatedAt,
 *                            removedFromContinueWatchingAt } } }
 */

type CloudProgress = WatchProgress & { removedFromContinueWatchingAt: number | null };

export function createWatchProgressCloudAdapter<Action>(): CloudSyncAdapter<
  WatchProgressLibrary,
  Action
> {
  return {
    documentId: CLOUD_DOCUMENT_IDS.watchProgress,
    toDocument: watchProgressToDocument,
    readDocument: (data) => progressToDocument(readCloudProgress(data)),
    fromDocument: (document, localLibrary) =>
      watchProgressFromCloud(readCloudProgress(document), localLibrary),
    mergeForFirstSync: (localDocument, cloudDocument) =>
      progressToDocument(
        mergeProgress(readCloudProgress(localDocument), readCloudProgress(cloudDocument)),
      ),
  };
}

export function watchProgressToDocument(library: WatchProgressLibrary): CloudDocument {
  const progress = new Map<string, CloudProgress>();

  for (const [videoId, videoProgress] of Object.entries(library.progressByVideoId)) {
    progress.set(videoId, {
      ...videoProgress,
      removedFromContinueWatchingAt: library.removedFromContinueWatchingAt[videoId] ?? null,
    });
  }

  return progressToDocument(progress);
}

function progressToDocument(progress: ReadonlyMap<string, CloudProgress>): CloudDocument {
  const videos: Record<string, CloudValue> = {};

  for (const [videoId, entry] of progress) {
    videos[videoId] = {
      positionSeconds: entry.positionSeconds,
      durationSeconds: entry.durationSeconds,
      watchedAt: entry.watchedAt,
      updatedAt: entry.updatedAt,
      removedFromContinueWatchingAt: entry.removedFromContinueWatchingAt,
    };
  }

  return { videos };
}

function readCloudProgress(data: unknown): Map<string, CloudProgress> {
  const videosValue =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>).videos : null;
  const progress = new Map<string, CloudProgress>();

  if (!isCloudMap(videosValue)) {
    return progress;
  }

  for (const [videoId, value] of Object.entries(videosValue)) {
    if (!isCloudMap(value)) {
      continue;
    }

    progress.set(videoId, {
      positionSeconds: readNumber(value.positionSeconds, 0),
      durationSeconds: readNumber(value.durationSeconds, 0),
      watchedAt: readNullableNumber(value.watchedAt),
      updatedAt: readNumber(value.updatedAt, 0),
      removedFromContinueWatchingAt: readNullableNumber(value.removedFromContinueWatchingAt),
    });
  }

  return progress;
}

/**
 * The progress of the cloud document, within the usual limit of tracked videos, keeping the
 * details this device has of those videos.
 */
function watchProgressFromCloud(
  progress: ReadonlyMap<string, CloudProgress>,
  localLibrary: WatchProgressLibrary,
): WatchProgressLibrary {
  const progressByVideoId = keepMostRecent(
    Object.fromEntries(
      [...progress].map(([videoId, { removedFromContinueWatchingAt: _removedAt, ...entry }]) => [
        videoId,
        entry,
      ]),
    ),
  );
  const removedAtByVideoId = Object.fromEntries(
    [...progress].flatMap(([videoId, entry]) =>
      entry.removedFromContinueWatchingAt === null
        ? []
        : [[videoId, entry.removedFromContinueWatchingAt]],
    ),
  );
  // Details of the video open in the player, which has no progress yet, stay too.
  const videoDetailsById = Object.fromEntries(
    Object.entries(localLibrary.videoDetailsById).filter(
      ([videoId]) => videoId in progressByVideoId || !(videoId in localLibrary.progressByVideoId),
    ),
  );

  return {
    progressByVideoId,
    videoDetailsById,
    removedFromContinueWatchingAt: keepRemovalsOfTrackedVideos(
      removedAtByVideoId,
      progressByVideoId,
    ),
  };
}

/**
 * The first sync of a device that already had progress: for each video, the most recently
 * updated entry wins, wherever it was kept.
 */
export function mergeProgress(
  localProgress: ReadonlyMap<string, CloudProgress>,
  cloudProgress: ReadonlyMap<string, CloudProgress>,
): Map<string, CloudProgress> {
  const merged = new Map(cloudProgress);

  for (const [videoId, localEntry] of localProgress) {
    const cloudEntry = merged.get(videoId);

    if (!cloudEntry || localEntry.updatedAt > cloudEntry.updatedAt) {
      merged.set(videoId, {
        ...localEntry,
        watchedAt: localEntry.watchedAt ?? cloudEntry?.watchedAt ?? null,
      });
    }
  }

  return merged;
}
