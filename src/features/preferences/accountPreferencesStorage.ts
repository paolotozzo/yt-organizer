import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadSortOrder } from '@/features/sorting/sortingStorage';
import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import {
  DEFAULT_ACCOUNT_PREFERENCES,
  parseAccountPreferences,
  type AccountPreferences,
} from './accountPreferences';

/**
 * Where older versions kept these choices: on the device for every account, and the sort order
 * per account. They seed the account's preferences the first time it loads them.
 */
const LEGACY_DEVICE_KEYS = {
  hideShorts: 'videos:hideShorts',
  dailyBudgetMinutes: 'today:budgetMinutes',
  hideWatched: 'topicFeed:hideWatched',
} as const;

export async function loadAccountPreferences(userId: string): Promise<AccountPreferences> {
  const storedValue = await readUserDocument('preferences', userId);

  if (storedValue !== null) {
    return parseAccountPreferences(JSON.parse(storedValue));
  }

  return loadLegacyPreferences(userId);
}

export async function saveAccountPreferences(
  userId: string,
  preferences: AccountPreferences,
): Promise<void> {
  await writeUserDocument('preferences', userId, JSON.stringify(preferences));
}

async function loadLegacyPreferences(userId: string): Promise<AccountPreferences> {
  try {
    const [[, hideShorts], [, dailyBudgetMinutes], [, hideWatched]] = await AsyncStorage.multiGet([
      LEGACY_DEVICE_KEYS.hideShorts,
      LEGACY_DEVICE_KEYS.dailyBudgetMinutes,
      LEGACY_DEVICE_KEYS.hideWatched,
    ]);
    const channelSortOrder = await loadSortOrder(userId).catch(() => null);

    return parseAccountPreferences({
      hideShorts: hideShorts === null ? undefined : hideShorts === 'true',
      dailyBudgetMinutes: dailyBudgetMinutes === null ? undefined : Number(dailyBudgetMinutes),
      hideWatched: hideWatched === null ? undefined : hideWatched === 'true',
      channelSortOrder,
    });
  } catch (error) {
    console.warn('Could not read the earlier settings from the device', error);
    return DEFAULT_ACCOUNT_PREFERENCES;
  }
}
