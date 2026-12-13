/**
 * A client-side cap on the YouTube Data API units one account may spend per day, so a buggy or
 * abusive client can't use up the whole project's daily quota (10,000 units shared by every
 * user). A typical day costs about 105 units.
 */

/** About ten typical days, so heavy use is fine and only runaway use is stopped. */
export const DAILY_QUOTA_BUDGET_UNITS = 1_000;

/** What YouTube charges per call: list requests cost 1 unit, inserts and deletes 50. */
export const QUOTA_UNIT_COSTS = {
  read: 1,
  write: 50,
} as const;

/**
 * YouTube's quota resets at midnight Pacific time. A fixed UTC-8 offset is close enough for a
 * client-side cap: the day only ever ends an hour early in summer.
 */
const PACIFIC_STANDARD_TIME_OFFSET_MS = 8 * 60 * 60 * 1000;

export type QuotaUsage = {
  /** The quota day, as YYYY-MM-DD in Pacific standard time. */
  day: string;
  unitsUsed: number;
};

export function quotaDayAt(now: number): string {
  return new Date(now - PACIFIC_STANDARD_TIME_OFFSET_MS).toISOString().slice(0, 10);
}

/** The usage of the current quota day: stored usage from an earlier day counts as none. */
export function usageForToday(usage: QuotaUsage | null, now: number): QuotaUsage {
  const today = quotaDayAt(now);
  return usage?.day === today ? usage : { day: today, unitsUsed: 0 };
}

export function hasBudgetFor(
  usage: QuotaUsage | null,
  units: number,
  now: number,
  dailyBudget: number = DAILY_QUOTA_BUDGET_UNITS,
): boolean {
  return usageForToday(usage, now).unitsUsed + units <= dailyBudget;
}

export function addUsage(usage: QuotaUsage | null, units: number, now: number): QuotaUsage {
  const todayUsage = usageForToday(usage, now);
  return { day: todayUsage.day, unitsUsed: todayUsage.unitsUsed + units };
}

export function parseQuotaUsage(serializedUsage: string | null): QuotaUsage | null {
  if (!serializedUsage) {
    return null;
  }

  try {
    const value: unknown = JSON.parse(serializedUsage);
    return isQuotaUsage(value) ? value : null;
  } catch {
    return null;
  }
}

function isQuotaUsage(value: unknown): value is QuotaUsage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as QuotaUsage).day === 'string' &&
    typeof (value as QuotaUsage).unitsUsed === 'number'
  );
}
