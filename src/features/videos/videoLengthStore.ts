import { youtubeCacheEntryNames } from '@/features/youtube/youtubeCachePolicy';
import { readCachedEntry, writeCachedEntry } from '@/features/youtube/youtubeDataCache';

import {
  dropExpiredVideoLengths,
  findVideoIdsWithoutLength,
  isVideoLengthRecord,
  mergeVideoLengths,
  type VideoLengthRecord,
} from './videoLengthCache';
import { fetchVideoLengthsAndShapes } from './videoLengthsApi';

/**
 * The lengths and shapes stored on this device; reading costs no request. Entries older than
 * 30 days are left out, so they count as missing and are fetched again when needed.
 */
export async function readStoredVideoLengths(userId: string): Promise<VideoLengthRecord> {
  const cachedEntry = await readCachedEntry(
    userId,
    youtubeCacheEntryNames.videoLengths,
    isVideoLengthRecord,
  );
  return dropExpiredVideoLengths(cachedEntry?.value ?? {}, Date.now());
}

// Several screens can ask at once (Today and Topics stay mounted side by side). Running the
// requests one after another means a later one finds what an earlier one fetched instead of
// paying for it again, and no screen overwrites the lengths another one just stored.
let lastStoreUpdate: Promise<unknown> = Promise.resolve();

/**
 * Asks YouTube for the lengths and shapes of the given videos that aren't stored yet (50 per
 * quota unit), stores them, and returns everything stored. Rejects when YouTube can't be
 * reached.
 */
export function fetchMissingVideoLengths(
  userId: string,
  videoIds: readonly string[],
  getAccessToken: () => Promise<string>,
): Promise<VideoLengthRecord> {
  const storeUpdate = lastStoreUpdate
    .catch(() => undefined)
    .then(() => fetchAndStoreMissingLengths(userId, videoIds, getAccessToken));
  lastStoreUpdate = storeUpdate;
  return storeUpdate;
}

async function fetchAndStoreMissingLengths(
  userId: string,
  videoIds: readonly string[],
  getAccessToken: () => Promise<string>,
): Promise<VideoLengthRecord> {
  const storedRecord = await readStoredVideoLengths(userId);
  const missingVideoIds = findVideoIdsWithoutLength(storedRecord, videoIds);

  if (missingVideoIds.length === 0) {
    return storedRecord;
  }

  const fetchedLengths = await fetchVideoLengthsAndShapes(await getAccessToken(), missingVideoIds);
  const mergedRecord = mergeVideoLengths(storedRecord, fetchedLengths, videoIds, Date.now());
  await writeCachedEntry(userId, youtubeCacheEntryNames.videoLengths, mergedRecord);
  return mergedRecord;
}
