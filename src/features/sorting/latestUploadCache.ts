/** When a channel last uploaded, as read from its free uploads feed. */
export type LatestUploadCheck = {
  /** When the app asked YouTube, in epoch milliseconds. */
  checkedAt: number;
  /** Publish time of the newest upload in epoch milliseconds, or null if there is none. */
  latestUploadAt: number | null;
};

export type LatestUploadCache = Record<string, LatestUploadCheck>;

/** Drops channels the user no longer subscribes to, so the stored cache doesn't grow forever. */
export function keepSubscribedChannels(
  cache: LatestUploadCache,
  subscribedChannelIds: ReadonlySet<string>,
): LatestUploadCache {
  return Object.fromEntries(
    Object.entries(cache).filter(([channelId]) => subscribedChannelIds.has(channelId)),
  );
}

/** Checks data read back from the cache before trusting it. */
export function isLatestUploadCache(value: unknown): value is LatestUploadCache {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(isLatestUploadCheck)
  );
}

function isLatestUploadCheck(value: unknown): value is LatestUploadCheck {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.checkedAt === 'number' &&
    (candidate.latestUploadAt === null || typeof candidate.latestUploadAt === 'number')
  );
}
