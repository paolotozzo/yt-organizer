/**
 * Video lengths already fetched from YouTube, kept on the device. A length never changes, so
 * each video is only ever asked for once while it stays in the user's recent uploads.
 */
export type VideoDurationRecord = Record<string, number | null>;

/** The videos whose length has not been fetched yet. */
export function findVideoIdsWithoutDuration(
  record: VideoDurationRecord,
  videoIds: readonly string[],
): string[] {
  return videoIds.filter((videoId) => !(videoId in record));
}

/**
 * The known lengths plus the newly fetched ones, keeping only the videos still asked for so
 * the stored record doesn't grow forever as uploads age out of the plan.
 */
export function mergeVideoDurations(
  record: VideoDurationRecord,
  fetchedDurations: ReadonlyMap<string, number | null>,
  videoIdsToKeep: readonly string[],
): VideoDurationRecord {
  const mergedRecord: VideoDurationRecord = {};

  for (const videoId of videoIdsToKeep) {
    const duration = fetchedDurations.has(videoId)
      ? fetchedDurations.get(videoId)
      : record[videoId];

    if (duration !== undefined) {
      mergedRecord[videoId] = duration;
    }
  }

  return mergedRecord;
}

/** Checks data read back from the cache before trusting it as a record of lengths. */
export function isVideoDurationRecord(value: unknown): value is VideoDurationRecord {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((duration) => duration === null || typeof duration === 'number')
  );
}
