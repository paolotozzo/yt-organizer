import type { PaywallConfig } from './paywallConfig';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How long a device that has never heard from the server about this account (e.g. its first
 * start after the update that added the paywall) gives full access while it waits. A device kept
 * offline on purpose drops to Free after that.
 */
export const UNCONFIRMED_ACCESS_MS = DAY_MS;

/** The account's document at entitlements/{uid}, as the app reads it. */
export type Entitlement = {
  /** Null while the trial start the device just wrote waits for the server's time. */
  trialStartedAt: number | null;
  isPro: boolean;
};

export type AccessTier =
  /** The paywall is switched off: every feature for everyone. */
  | 'open'
  | 'pro'
  | 'trial'
  | 'free';

export type ProAccess = {
  tier: AccessTier;
  /** Every feature: Pro, a running trial or the paywall switched off. */
  hasFullAccess: boolean;
  /** When the trial ends, while it runs. */
  trialEndsAt: number | null;
  /**
   * Whether the tier comes from what the server said (now or, offline, recently). Sync waits for
   * it, and nothing about the Free limits is written to the server before it.
   */
  isConfirmed: boolean;
};

/** What the server last said, kept on the device for offline starts. */
export type ServerAnswer = {
  config: PaywallConfig;
  /** Null when the account has no entitlement document yet; its trial is about to start. */
  entitlement: Entitlement | null;
  receivedAt: number;
};

export function computeAccess(answer: ServerAnswer, now: number): ProAccess {
  const { config, entitlement } = answer;
  const isOutdated = now - answer.receivedAt > config.offlineGraceDays * DAY_MS;

  // Offline for too long, only the trial still counts: it ends by the clock anyway.
  if (!config.paywallEnabled && !isOutdated) {
    return { tier: 'open', hasFullAccess: true, trialEndsAt: null, isConfirmed: true };
  }

  if (entitlement?.isPro && !isOutdated) {
    return { tier: 'pro', hasFullAccess: true, trialEndsAt: null, isConfirmed: true };
  }

  const trialStartedAt = entitlement ? (entitlement.trialStartedAt ?? answer.receivedAt) : now;
  const trialEndsAt = trialStartedAt + config.trialDays * DAY_MS;

  return now < trialEndsAt
    ? { tier: 'trial', hasFullAccess: true, trialEndsAt, isConfirmed: true }
    : { tier: 'free', hasFullAccess: false, trialEndsAt: null, isConfirmed: true };
}

/**
 * Before any answer from the server: full access for a short while, so an existing user's
 * first start after an update doesn't flash locks, then Free.
 */
export function computeUnconfirmedAccess(waitingSince: number, now: number): ProAccess {
  const isStillWaiting = now - waitingSince < UNCONFIRMED_ACCESS_MS;
  return {
    tier: isStillWaiting ? 'trial' : 'free',
    hasFullAccess: isStillWaiting,
    trialEndsAt: null,
    isConfirmed: false,
  };
}

/**
 * Days left in a running trial, counting a part of a day as a whole one. Never more than the
 * trial's length: a device clock slightly behind the server's would add a day right after it starts.
 */
export function countTrialDaysLeft(trialEndsAt: number, now: number, trialDays: number): number {
  const daysLeft = Math.ceil((trialEndsAt - now) / DAY_MS);
  return Math.max(1, Math.min(daysLeft, trialDays));
}

/** A Free account's choice of active topics, at activeTopics/{uid}. */
export type ActiveTopicChoice = {
  folderIds: string[];
  /** False while it is the app's own first pick, which the person may replace at once. */
  chosenByPerson: boolean;
  /** Null while the device's write waits for the server's time. */
  changedAt: number | null;
};

export type TopicAccess = {
  /** Topics whose feeds load and that can be changed, in display order. */
  activeFolderIds: ReadonlySet<string>;
  lockedFolderIds: ReadonlySet<string>;
  /** True when topics are locked and the account has no choice yet; the app saves its own. */
  needsFirstPick: boolean;
};

/**
 * Which topics a Free account keeps: the ones it chose that still exist, topped up in display
 * order when it deleted some. With full access, or within the limit, every topic is active.
 */
export function resolveTopicAccess(
  folderIdsInOrder: readonly string[],
  choice: ActiveTopicChoice | null,
  limit: number,
  hasFullAccess: boolean,
): TopicAccess {
  if (hasFullAccess || folderIdsInOrder.length <= limit) {
    return {
      activeFolderIds: new Set(folderIdsInOrder),
      lockedFolderIds: new Set(),
      needsFirstPick: false,
    };
  }

  const existingFolderIds = new Set(folderIdsInOrder);
  const activeFolderIds = new Set(
    (choice?.folderIds ?? []).filter((folderId) => existingFolderIds.has(folderId)).slice(0, limit),
  );

  for (const folderId of folderIdsInOrder) {
    if (activeFolderIds.size >= limit) {
      break;
    }
    activeFolderIds.add(folderId);
  }

  return {
    activeFolderIds,
    lockedFolderIds: new Set(folderIdsInOrder.filter((folderId) => !activeFolderIds.has(folderId))),
    needsFirstPick: choice === null,
  };
}

/** When a Free account may next change its active topics; null when it may now. */
export function findNextTopicChangeAt(
  choice: ActiveTopicChoice | null,
  swapDays: number,
  now: number,
): number | null {
  if (!choice?.chosenByPerson) {
    return null;
  }

  const changedAt = choice.changedAt ?? now;
  const nextChangeAt = changedAt + swapDays * DAY_MS;
  return nextChangeAt > now ? nextChangeAt : null;
}

/** On Free, the first lists stay editable; the later ones become read-only. */
export function findEditableListIds(
  listIdsInOrder: readonly string[],
  limit: number,
  hasFullAccess: boolean,
): ReadonlySet<string> {
  return new Set(hasFullAccess ? listIdsInOrder : listIdsInOrder.slice(0, limit));
}

export function isSelectionBudgetAllowed(
  budgetMinutes: number,
  config: PaywallConfig,
  hasFullAccess: boolean,
): boolean {
  return hasFullAccess || config.freeSelectionBudgets.includes(budgetMinutes);
}
