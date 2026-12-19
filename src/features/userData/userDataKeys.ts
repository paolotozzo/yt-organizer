import { findUserCacheKeys } from '@/features/youtube/youtubeDataCacheKeys';

/**
 * Every store the app keeps on the device for one Google account, outside the YouTube data
 * cache. They live in the user data database (see userDataDocuments.ts); older versions kept
 * them in AsyncStorage under the same keys. A new per-account store must be added here and be
 * read and written with `readUserDocument` and `writeUserDocument`, so Disconnect and Delete my
 * data erase it too.
 */
export const USER_DATA_STORES = {
  folderLibrary: 'folderLibrary',
  savedVideoLibrary: 'savedVideoLibrary',
  watchProgress: 'watchProgress',
  channelSortOrder: 'channelSortOrder',
  todayPlan: 'today:plan',
  queueHistory: 'today:queueHistory',
  topicChannelsCheckedAt: 'topicChannelsCheckedAt',
  youtubeQuotaUsage: 'youtubeQuotaUsage',
  preferences: 'preferences',
  cloudSync: 'cloudSync',
  proAccess: 'proAccess',
  proNotices: 'proNotices',
} as const;

export type UserDataStore = keyof typeof USER_DATA_STORES;

/**
 * Keys older versions of the app wrote without an account id that still hold account data,
 * such as video ids. Nothing reads them any more; erasing any account's data removes them.
 */
const LEGACY_UNKEYED_USER_DATA_KEYS: readonly string[] = ['today:hiddenVideos'];

/**
 * The id of the account whose data is on the device. It lets the app erase that data when it
 * learns at startup that access was revoked, before any profile can be loaded.
 */
export const SIGNED_IN_USER_ID_KEY = 'account:signedInUserId';

export function buildUserDataKey(store: UserDataStore, userId: string): string {
  return `${USER_DATA_STORES[store]}:${userId}`;
}

/** The keys of every store of one account in the user data database. */
export function listUserDocumentKeys(userId: string): string[] {
  return (Object.keys(USER_DATA_STORES) as UserDataStore[]).map((store) =>
    buildUserDataKey(store, userId),
  );
}

/**
 * The AsyncStorage keys holding data of one account: its cached YouTube data, the unkeyed
 * leftovers of older versions and any of its stores not yet moved to the user data database.
 */
export function findUserDataKeys(storedKeys: readonly string[], userId: string): string[] {
  const ownStoreKeys = new Set([
    ...Object.values(USER_DATA_STORES).map((keyPrefix) => `${keyPrefix}:${userId}`),
    ...LEGACY_UNKEYED_USER_DATA_KEYS,
  ]);
  const cacheKeys = new Set(findUserCacheKeys(storedKeys, userId));

  return storedKeys.filter((key) => ownStoreKeys.has(key) || cacheKeys.has(key));
}
