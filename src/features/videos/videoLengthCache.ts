import { isApiDataExpired } from '@/features/youtube/apiDataRetention';

import type { VideoLengthAndShape } from './videoLengthsApi';

/**
 * A video's length, shape and Made for Kids status as stored, with when YouTube gave them: a
 * tuple rather than an object, which keeps a record of thousands of videos small enough to
 * read quickly on a TV. Records stored before the fetch time was added fail the check below
 * and are fetched again as screens need them.
 */
export type StoredVideoLength = [
  durationSeconds: number | null,
  isVerticalOrSquare: boolean | null,
  isMadeForKids: boolean | null,
  /** Epoch milliseconds; after 30 days the entry is dropped and fetched again when needed. */
  fetchedAt: number,
];

/**
 * Video lengths, shapes and Made for Kids statuses already fetched from YouTube, kept on the
 * device. They practically never change, so each video is asked for once every 30 days at most,
 * the longest YouTube's policies allow keeping them.
 */
export type VideoLengthRecord = Record<string, StoredVideoLength>;

/**
 * Enough for the recent uploads of a few hundred channels (15 each in their feeds) while
 * keeping the stored record small. The least recently asked for videos are forgotten first.
 */
export const MAX_STORED_VIDEO_LENGTHS = 5000;

export function toStoredVideoLength(
  lengthAndShape: VideoLengthAndShape,
  fetchedAt: number,
): StoredVideoLength {
  return [
    lengthAndShape.durationSeconds,
    lengthAndShape.isVerticalOrSquare,
    lengthAndShape.isMadeForKids,
    fetchedAt,
  ];
}

/** The record without entries older than 30 days; the same object when none are. */
export function dropExpiredVideoLengths(
  record: VideoLengthRecord,
  now: number,
): VideoLengthRecord {
  const entries = Object.entries(record);
  const currentEntries = entries.filter(([, storedLength]) => !isApiDataExpired(storedLength[3], now));

  return currentEntries.length === entries.length ? record : Object.fromEntries(currentEntries);
}

export function fromStoredVideoLength([
  durationSeconds,
  isVerticalOrSquare,
  isMadeForKids,
]: StoredVideoLength): VideoLengthAndShape {
  return { durationSeconds, isVerticalOrSquare, isMadeForKids };
}

/** The videos whose length has not been fetched yet. */
export function findVideoIdsWithoutLength(
  record: VideoLengthRecord,
  videoIds: readonly string[],
): string[] {
  return videoIds.filter((videoId) => !(videoId in record));
}

/**
 * The known lengths plus the newly fetched ones. Several screens share the record, so lengths
 * another screen asked for are kept too: the videos just asked for come first, then the others
 * from most to least recently asked for, until the record is full.
 */
export function mergeVideoLengths(
  record: VideoLengthRecord,
  fetchedLengths: ReadonlyMap<string, VideoLengthAndShape>,
  requestedVideoIds: readonly string[],
  fetchedAt: number,
  maxEntryCount = MAX_STORED_VIDEO_LENGTHS,
): VideoLengthRecord {
  const mergedRecord: VideoLengthRecord = {};
  let entryCount = 0;

  const addLength = (videoId: string, storedLength: StoredVideoLength | undefined) => {
    if (storedLength && !(videoId in mergedRecord) && entryCount < maxEntryCount) {
      mergedRecord[videoId] = storedLength;
      entryCount += 1;
    }
  };

  for (const videoId of requestedVideoIds) {
    const fetchedLength = fetchedLengths.get(videoId);
    addLength(
      videoId,
      fetchedLength ? toStoredVideoLength(fetchedLength, fetchedAt) : record[videoId],
    );
  }

  for (const [videoId, storedLength] of Object.entries(record)) {
    addLength(videoId, storedLength);
  }

  return mergedRecord;
}

/** What is worth storing of a record too large for the device: the videos asked for last. */
export function keepNewestVideoLengths(
  record: VideoLengthRecord,
  maxEntryCount = MAX_STORED_VIDEO_LENGTHS,
): VideoLengthRecord {
  return Object.fromEntries(Object.entries(record).slice(0, maxEntryCount));
}

/** Checks data read back from the cache before trusting it as a record of lengths. */
export function isVideoLengthRecord(value: unknown): value is VideoLengthRecord {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(isStoredVideoLength)
  );
}

function isStoredVideoLength(value: unknown): value is StoredVideoLength {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    (value[0] === null || typeof value[0] === 'number') &&
    (value[1] === null || typeof value[1] === 'boolean') &&
    (value[2] === null || typeof value[2] === 'boolean') &&
    typeof value[3] === 'number'
  );
}
