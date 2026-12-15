/**
 * What the queue remembers about the videos it showed, so it doesn't keep offering the same
 * ones: videos the user took out with "Not for me", and how often a video was shown and
 * passed over by a Reshuffle without being played.
 */
export type QueueHistory = {
  entriesByVideoId: Record<string, QueueHistoryEntry>;
};

export type QueueHistoryEntry = {
  /** How many replaced queues showed the video while it was never played. */
  timesPassedOver: number;
  /** When it was last passed over, in epoch milliseconds, or null if never. */
  lastPassedOverAt: number | null;
  /** When the user took it out with "Not for me", in epoch milliseconds, or null if not. */
  removedAt: number | null;
};

const DAY = 24 * 60 * 60 * 1000;

/** A video passed over this many times is held back for a while. */
export const PASSED_OVER_LIMIT = 3;
/** How long a video passed over too often stays out of new queues. */
export const PASSED_OVER_HOLD_BACK_MILLISECONDS = 3 * DAY;
/**
 * Entries older than this are dropped. By then the video is older than any queue looks back,
 * and video ids are YouTube data, which may be kept for 30 days at most.
 */
export const QUEUE_HISTORY_MAX_AGE_MILLISECONDS = 15 * DAY;

export function createEmptyQueueHistory(): QueueHistory {
  return { entriesByVideoId: {} };
}

/** Whether new queues should leave the video out for now. */
export function isHeldBackFromQueue(history: QueueHistory, videoId: string, now: number): boolean {
  const entry = history.entriesByVideoId[videoId];

  if (!entry) {
    return false;
  }

  if (entry.removedAt !== null) {
    return true;
  }

  return (
    entry.timesPassedOver >= PASSED_OVER_LIMIT &&
    entry.lastPassedOverAt !== null &&
    now - entry.lastPassedOverAt < PASSED_OVER_HOLD_BACK_MILLISECONDS
  );
}

/** Notes that the user took the video out of the queue with "Not for me". */
export function recordRemovedFromQueue(
  history: QueueHistory,
  videoId: string,
  now: number,
): QueueHistory {
  return updateEntry(history, videoId, (entry) => ({ ...entry, removedAt: now }));
}

/** Notes that a replaced queue showed these videos and none of them was played. */
export function recordPassedOver(
  history: QueueHistory,
  videoIds: readonly string[],
  now: number,
): QueueHistory {
  return videoIds.reduce(
    (updatedHistory, videoId) =>
      updateEntry(updatedHistory, videoId, (entry) => ({
        ...entry,
        timesPassedOver: entry.timesPassedOver + 1,
        lastPassedOverAt: now,
      })),
    history,
  );
}

/** The history without entries that no longer matter, or that may no longer be kept. */
export function pruneQueueHistory(history: QueueHistory, now: number): QueueHistory {
  const entries = Object.entries(history.entriesByVideoId).filter(
    ([, entry]) => now - lastChangedAt(entry) <= QUEUE_HISTORY_MAX_AGE_MILLISECONDS,
  );

  return { entriesByVideoId: Object.fromEntries(entries) };
}

/** Reads a stored history, dropping entries that are malformed or too old. */
export function parseQueueHistory(storedValue: string, now: number): QueueHistory {
  try {
    return readQueueHistory(JSON.parse(storedValue), now);
  } catch {
    return createEmptyQueueHistory();
  }
}

/** Reads a history kept as a plain value, e.g. in the cloud, like `parseQueueHistory`. */
export function readQueueHistory(value: unknown, now: number): QueueHistory {
  const entriesByVideoId =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>).entriesByVideoId
      : null;

  if (typeof entriesByVideoId !== 'object' || entriesByVideoId === null) {
    return createEmptyQueueHistory();
  }

  const validEntries = Object.entries(entriesByVideoId).filter(([, entry]) =>
    isQueueHistoryEntry(entry),
  ) as [string, QueueHistoryEntry][];

  return pruneQueueHistory({ entriesByVideoId: Object.fromEntries(validEntries) }, now);
}

/**
 * Both histories in one: for each video, the most passes over and the latest times. Used when a
 * device that kept its own history syncs for the first time.
 */
export function mergeQueueHistories(first: QueueHistory, second: QueueHistory): QueueHistory {
  const entriesByVideoId = { ...first.entriesByVideoId };

  for (const [videoId, entry] of Object.entries(second.entriesByVideoId)) {
    const otherEntry = entriesByVideoId[videoId];
    entriesByVideoId[videoId] = otherEntry
      ? {
          timesPassedOver: Math.max(entry.timesPassedOver, otherEntry.timesPassedOver),
          lastPassedOverAt: latest(entry.lastPassedOverAt, otherEntry.lastPassedOverAt),
          removedAt: latest(entry.removedAt, otherEntry.removedAt),
        }
      : entry;
  }

  return { entriesByVideoId };
}

function latest(first: number | null, second: number | null): number | null {
  if (first === null || second === null) {
    return first ?? second;
  }

  return Math.max(first, second);
}

function updateEntry(
  history: QueueHistory,
  videoId: string,
  change: (entry: QueueHistoryEntry) => QueueHistoryEntry,
): QueueHistory {
  const entry = history.entriesByVideoId[videoId] ?? {
    timesPassedOver: 0,
    lastPassedOverAt: null,
    removedAt: null,
  };

  return { entriesByVideoId: { ...history.entriesByVideoId, [videoId]: change(entry) } };
}

function lastChangedAt(entry: QueueHistoryEntry): number {
  return Math.max(entry.lastPassedOverAt ?? 0, entry.removedAt ?? 0);
}

function isQueueHistoryEntry(value: unknown): value is QueueHistoryEntry {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const entry = value as Record<string, unknown>;
  return (
    typeof entry.timesPassedOver === 'number' &&
    (entry.lastPassedOverAt === null || typeof entry.lastPassedOverAt === 'number') &&
    (entry.removedAt === null || typeof entry.removedAt === 'number')
  );
}
