import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';
import { isChannelVideo } from '@/features/videos/channelVideo';

import {
  createEmptyWatchProgressLibrary,
  type WatchedVideoDetails,
  type WatchProgress,
  type WatchProgressLibrary,
} from './watchProgress';

/** Bump when the stored shape changes, and migrate older versions in the parser below. */
const WATCH_PROGRESS_SCHEMA_VERSION = 1;

/**
 * One record per Google account, outside the YouTube data cache, so "Clear cached data"
 * never forgets what the user watched.
 */
export async function loadWatchProgressLibrary(userId: string): Promise<WatchProgressLibrary> {
  return parseStoredWatchProgress(await readUserDocument('watchProgress', userId));
}

export async function saveWatchProgressLibrary(
  userId: string,
  library: WatchProgressLibrary,
): Promise<void> {
  const storedValue = { schemaVersion: WATCH_PROGRESS_SCHEMA_VERSION, library };
  await writeUserDocument('watchProgress', userId, JSON.stringify(storedValue));
}

/** Reads the stored record defensively: malformed entries are dropped instead of crashing. */
function parseStoredWatchProgress(serializedValue: string | null): WatchProgressLibrary {
  if (!serializedValue) {
    return createEmptyWatchProgressLibrary();
  }

  try {
    const storedValue: unknown = JSON.parse(serializedValue);

    if (
      !isRecord(storedValue) ||
      storedValue.schemaVersion !== WATCH_PROGRESS_SCHEMA_VERSION ||
      !isRecord(storedValue.library) ||
      !isRecord(storedValue.library.progressByVideoId)
    ) {
      return createEmptyWatchProgressLibrary();
    }

    const validEntries = Object.entries(storedValue.library.progressByVideoId).filter(
      (entry): entry is [string, WatchProgress] => isWatchProgress(entry[1]),
    );

    // Added later without a schema change: older records simply have no details or removals.
    const storedDetails = isRecord(storedValue.library.videoDetailsById)
      ? storedValue.library.videoDetailsById
      : {};
    const validDetails = Object.entries(storedDetails)
      .filter((entry): entry is [string, StoredWatchedVideoDetails] =>
        isStoredWatchedVideoDetails(entry[1]),
      )
      .map(([videoId, details]): [string, WatchedVideoDetails] => [
        videoId,
        withFetchedAt(details, validEntries),
      ]);

    const storedRemovals = isRecord(storedValue.library.removedFromContinueWatchingAt)
      ? storedValue.library.removedFromContinueWatchingAt
      : {};
    const validRemovals = Object.entries(storedRemovals).filter(
      (entry): entry is [string, number] => typeof entry[1] === 'number',
    );

    return {
      progressByVideoId: Object.fromEntries(validEntries),
      videoDetailsById: Object.fromEntries(validDetails),
      removedFromContinueWatchingAt: Object.fromEntries(validRemovals),
    };
  } catch {
    return createEmptyWatchProgressLibrary();
  }
}

function isWatchProgress(value: unknown): value is WatchProgress {
  return (
    isRecord(value) &&
    typeof value.positionSeconds === 'number' &&
    typeof value.durationSeconds === 'number' &&
    (value.watchedAt === null || typeof value.watchedAt === 'number') &&
    typeof value.updatedAt === 'number'
  );
}

/** Details as stored; `fetchedAt` is missing from those stored before it was added. */
type StoredWatchedVideoDetails = Omit<WatchedVideoDetails, 'fetchedAt'> & { fetchedAt?: unknown };

/**
 * Details stored without `fetchedAt` were remembered when the video was opened, so they date
 * from its last progress, or count as expired when it has none.
 */
function withFetchedAt(
  details: StoredWatchedVideoDetails,
  progressEntries: [string, WatchProgress][],
): WatchedVideoDetails {
  if (typeof details.fetchedAt === 'number') {
    return { ...details, fetchedAt: details.fetchedAt };
  }

  const progress = progressEntries.find(([videoId]) => videoId === details.videoId)?.[1];
  return { ...details, fetchedAt: progress?.updatedAt ?? 0 };
}

function isStoredWatchedVideoDetails(value: unknown): value is StoredWatchedVideoDetails {
  if (!isChannelVideo(value)) {
    return false;
  }

  const candidate = value as unknown as Record<string, unknown>;

  return (
    typeof candidate.channelId === 'string' &&
    typeof candidate.channelTitle === 'string' &&
    (candidate.channelThumbnailUrl === null || typeof candidate.channelThumbnailUrl === 'string')
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
