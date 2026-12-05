/**
 * YouTube's API policies (III.E.4) let an app keep API data for at most 30 days: after that,
 * each stored copy must be fetched again or deleted. Every copy the app keeps beyond a cache
 * (saved lists, watch progress details, video lengths) records when it was fetched and follows
 * this rule. The user's own data, such as when they saved a video or where they stopped, is
 * not API data and is kept.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Copies this old are fetched again, leaving a few days for a refresh that fails to retry. */
export const API_DATA_REFRESH_AGE_MILLISECONDS = 25 * DAY;

/** No copy may be older than this; one that couldn't be refreshed in time is deleted. */
export const API_DATA_MAX_AGE_MILLISECONDS = 30 * DAY;

/**
 * Whether a copy fetched at `fetchedAt` should be fetched again. A copy dated in the future
 * means the clock moved, so its real age is unknown and it is refreshed too.
 */
export function isApiDataDueForRefresh(fetchedAt: number, now: number): boolean {
  const age = now - fetchedAt;
  return age < 0 || age >= API_DATA_REFRESH_AGE_MILLISECONDS;
}

/** Whether a copy fetched at `fetchedAt` is past the 30 days and must be deleted. */
export function isApiDataExpired(fetchedAt: number, now: number): boolean {
  return now - fetchedAt > API_DATA_MAX_AGE_MILLISECONDS;
}
