import { CHANNEL_SORT_ORDERS, type ChannelSortOrder } from '@/features/sorting/channelSorting';

/**
 * Choices that follow the Google account to every device: Hide Shorts, the daily viewing
 * budget, Hide watched in topic feeds and the channel sort order.
 */
export type AccountPreferences = {
  hideShorts: boolean;
  dailyBudgetMinutes: number;
  hideWatched: boolean;
  channelSortOrder: ChannelSortOrder;
};

export const DEFAULT_ACCOUNT_PREFERENCES: AccountPreferences = {
  hideShorts: false,
  dailyBudgetMinutes: 30,
  hideWatched: false,
  channelSortOrder: 'relevance',
};

export type AccountPreferencesAction =
  | { type: 'preferencesLoaded'; preferences: AccountPreferences }
  | { type: 'preferencesChanged'; change: Partial<AccountPreferences> };

export function accountPreferencesReducer(
  preferences: AccountPreferences,
  action: AccountPreferencesAction,
): AccountPreferences {
  switch (action.type) {
    case 'preferencesLoaded':
      return action.preferences;
    case 'preferencesChanged':
      return { ...preferences, ...action.change };
  }
}

/**
 * Reads stored preferences, keeping only known, well-formed values; the defaults fill the rest.
 * `fallback` gives the values to use where the stored ones are missing.
 */
export function parseAccountPreferences(
  value: unknown,
  fallback: AccountPreferences = DEFAULT_ACCOUNT_PREFERENCES,
): AccountPreferences {
  const candidate =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const knownSortOrder = CHANNEL_SORT_ORDERS.find(
    (option) => option.value === candidate.channelSortOrder,
  );
  const budget = candidate.dailyBudgetMinutes;

  return {
    hideShorts:
      typeof candidate.hideShorts === 'boolean' ? candidate.hideShorts : fallback.hideShorts,
    dailyBudgetMinutes:
      typeof budget === 'number' && Number.isFinite(budget) && budget > 0
        ? budget
        : fallback.dailyBudgetMinutes,
    hideWatched:
      typeof candidate.hideWatched === 'boolean' ? candidate.hideWatched : fallback.hideWatched,
    channelSortOrder: knownSortOrder?.value ?? fallback.channelSortOrder,
  };
}
