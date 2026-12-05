import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import { addUsage, hasBudgetFor, parseQuotaUsage, usageForToday, type QuotaUsage } from './quotaBudget';

/** Usage is saved at most this often, so a burst of requests causes one write. */
const SAVE_DELAY_MS = 2_000;

type TrackedAccount = {
  userId: string;
  usage: QuotaUsage | null;
  /** Units spent before the stored usage was read; added to it once it is. */
  unitsSpentBeforeLoad: number;
  isLoaded: boolean;
  saveTimer: ReturnType<typeof setTimeout> | null;
};

let trackedAccount: TrackedAccount | null = null;

/**
 * Starts counting the signed-in account's YouTube units against its daily budget, continuing
 * from what it already spent today. Call `stopTrackingQuotaBudget` when the session ends.
 */
export function startTrackingQuotaBudget(userId: string): void {
  stopTrackingQuotaBudget();
  const account: TrackedAccount = {
    userId,
    usage: null,
    unitsSpentBeforeLoad: 0,
    isLoaded: false,
    saveTimer: null,
  };
  trackedAccount = account;

  readUserDocument('youtubeQuotaUsage', userId)
    .then(parseQuotaUsage)
    .catch(() => null)
    .then((storedUsage) => {
      if (trackedAccount !== account) {
        return;
      }

      account.usage = addUsage(storedUsage, account.unitsSpentBeforeLoad, Date.now());
      account.isLoaded = true;
      scheduleSave(account);
    });
}

/**
 * Stops counting, dropping any unsaved usage. Called when the session ends, before the account's
 * data may be erased, so no late save writes it back.
 */
export function stopTrackingQuotaBudget(): void {
  if (trackedAccount?.saveTimer) {
    clearTimeout(trackedAccount.saveTimer);
  }

  trackedAccount = null;
}

/**
 * Records `units` as spent when today's budget allows it, and returns whether it did. Without a
 * signed-in account there is nothing to count, so it always allows the call.
 */
export function trySpendQuotaUnits(units: number, now: number = Date.now()): boolean {
  const account = trackedAccount;

  if (!account) {
    return true;
  }

  if (!account.isLoaded) {
    account.unitsSpentBeforeLoad += units;
    return true;
  }

  if (!hasBudgetFor(account.usage, units, now)) {
    return false;
  }

  account.usage = addUsage(account.usage, units, now);
  scheduleSave(account);
  return true;
}

/** Today's spent units of the signed-in account, e.g. to attach to a quota error report. */
export function quotaUnitsUsedToday(now: number = Date.now()): number | null {
  return trackedAccount?.isLoaded ? usageForToday(trackedAccount.usage, now).unitsUsed : null;
}

function scheduleSave(account: TrackedAccount): void {
  if (account.saveTimer) {
    return;
  }

  account.saveTimer = setTimeout(() => {
    account.saveTimer = null;

    if (trackedAccount !== account || !account.usage) {
      return;
    }

    // Losing a count only makes the cap a little lenient, so it isn't worth alerting about.
    writeUserDocument('youtubeQuotaUsage', account.userId, JSON.stringify(account.usage)).catch(
      (error: unknown) => console.warn('Could not save the YouTube usage count', error),
    );
  }, SAVE_DELAY_MS);
}
