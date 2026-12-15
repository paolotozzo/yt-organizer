import { isApiDataExpired } from '@/features/youtube/apiDataRetention';

/** A plan as stored: which videos, picked for which budget, with or without Shorts. */
export type SavedPlan = {
  videoIds: string[];
  budgetMinutes: number;
  /** Optional because plans saved before Hide Shorts existed don't have it; they had Shorts. */
  excludesShorts?: boolean;
  /**
   * When the plan was made, in epoch milliseconds. Its video ids come from YouTube, so a plan
   * older than 30 days is dropped and a new one is made (see apiDataRetention.ts).
   */
  createdAt: number;
};

/**
 * Reads a stored plan, or null when it is malformed or older than 30 days. A plan stored
 * before `createdAt` existed counts as made now, so it lasts at most 30 more days.
 */
export function parseSavedPlan(storedValue: string, now: number): SavedPlan | null {
  try {
    return readSavedPlan(JSON.parse(storedValue), now);
  } catch {
    return null;
  }
}

/** Reads a plan kept as a plain value, e.g. in the cloud, like `parseSavedPlan`. */
export function readSavedPlan(value: unknown, now: number): SavedPlan | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const isValid =
    typeof candidate.budgetMinutes === 'number' &&
    (candidate.excludesShorts === undefined || typeof candidate.excludesShorts === 'boolean') &&
    (candidate.createdAt === undefined || typeof candidate.createdAt === 'number') &&
    Array.isArray(candidate.videoIds) &&
    candidate.videoIds.every((videoId) => typeof videoId === 'string');

  if (!isValid) {
    return null;
  }

  const plan: SavedPlan = {
    videoIds: candidate.videoIds as string[],
    budgetMinutes: candidate.budgetMinutes as number,
    ...(candidate.excludesShorts === undefined
      ? {}
      : { excludesShorts: candidate.excludesShorts as boolean }),
    createdAt: (candidate.createdAt as number | undefined) ?? now,
  };
  return isApiDataExpired(plan.createdAt, now) ? null : plan;
}
