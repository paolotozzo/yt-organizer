import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createEmptyFolderLibrary } from '@/features/folders/folderLibrary';
import { saveFolderLibrary } from '@/features/folders/folderLibraryStorage';
import { recordTopicChannelsChecked } from '@/features/folders/topicChannelRetention';
import { createEmptyWatchProgressLibrary } from '@/features/player/watchProgress';
import { saveWatchProgressLibrary } from '@/features/player/watchProgressStorage';
import { DEFAULT_ACCOUNT_PREFERENCES } from '@/features/preferences/accountPreferences';
import { saveAccountPreferences } from '@/features/preferences/accountPreferencesStorage';
import { deviceSavedVideoLibraryStore } from '@/features/savedLists/savedVideoLibraryStore';
import { createEmptySavedVideoLibrary } from '@/features/savedLists/savedVideoLists';
import { writeCachedEntry } from '@/features/youtube/youtubeDataCache';
import { buildCacheKey } from '@/features/youtube/youtubeDataCacheKeys';

import { InMemoryKeyValueStore } from './testing/inMemoryKeyValueStore';
import { writeUserDocument } from './userDataDocuments';
import { buildUserDataKey, SIGNED_IN_USER_ID_KEY } from './userDataKeys';
import {
  deleteUserData,
  readRememberedSignedInUser,
  rememberSignedInUser,
} from './userDataStorage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: jest.requireActual<typeof import('./testing/inMemoryKeyValueStore')>(
    './testing/inMemoryKeyValueStore',
  ).InMemoryKeyValueStore,
}));

const mockClearDiskCache = jest.fn(async () => true);
const mockClearMemoryCache = jest.fn(async () => true);

jest.mock('expo-image', () => ({
  Image: {
    clearDiskCache: () => mockClearDiskCache(),
    clearMemoryCache: () => mockClearMemoryCache(),
  },
}));

const USER_ID = '1234567890';
const OTHER_USER_ID = '9876543210';
const DEVICE_PREFERENCE_KEY = 'videos:hideShorts';
const SUBSCRIPTIONS_CACHE_KEY = buildCacheKey(USER_ID, 'subscriptions');
/** The user data database, as the stores open it. */
const userDataDatabase = new InMemoryKeyValueStore('userData.db');

/** Saves something in every per-account store, through each store's own save function. */
async function fillEveryStore(userId: string): Promise<void> {
  await saveFolderLibrary(userId, createEmptyFolderLibrary());
  await deviceSavedVideoLibraryStore.save(userId, createEmptySavedVideoLibrary());
  await saveWatchProgressLibrary(userId, createEmptyWatchProgressLibrary());
  await saveAccountPreferences(userId, DEFAULT_ACCOUNT_PREFERENCES);
  // Older versions kept the sort order on its own.
  await writeUserDocument('channelSortOrder', userId, 'relevance');
  await writeUserDocument('cloudSync', userId, '{}');
  // Today's plan is saved by a hook, so it is written the way the hook writes it.
  await writeUserDocument('todayPlan', userId, '{"videoIds":[]}');
  await recordTopicChannelsChecked(userId, Date.now());
  await writeCachedEntry(userId, 'subscriptions', []);
}

/** A store an older version left in AsyncStorage, not yet moved to the user data database. */
async function leaveUnmigratedStore(userId: string): Promise<void> {
  await AsyncStorage.setItem(buildUserDataKey('watchProgress', userId), '{"schemaVersion":1}');
}

beforeEach(async () => {
  await AsyncStorage.clear();
  InMemoryKeyValueStore.clearAll();
  mockClearDiskCache.mockClear();
  mockClearMemoryCache.mockClear();
  await rememberSignedInUser(USER_ID);
});

describe('deleteUserData', () => {
  it("erases every store of the account and keeps other accounts' data and preferences", async () => {
    await fillEveryStore(USER_ID);
    await fillEveryStore(OTHER_USER_ID);
    await leaveUnmigratedStore(USER_ID);
    await leaveUnmigratedStore(OTHER_USER_ID);
    await AsyncStorage.setItem(DEVICE_PREFERENCE_KEY, 'true');
    const otherAccountCacheKeys = (await AsyncStorage.getAllKeys()).filter((key) =>
      key.includes(OTHER_USER_ID),
    );
    const otherAccountDocumentKeys = (await userDataDatabase.getAllKeys()).filter((key) =>
      key.includes(OTHER_USER_ID),
    );
    expect(otherAccountCacheKeys).toHaveLength(2);
    expect(otherAccountDocumentKeys).toHaveLength(8);

    await deleteUserData(USER_ID, 'requestedByUser');

    expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(
      [...otherAccountCacheKeys, DEVICE_PREFERENCE_KEY, SIGNED_IN_USER_ID_KEY].sort(),
    );
    expect(await userDataDatabase.getAllKeys()).toEqual(otherAccountDocumentKeys);
  });

  it('clears the cached thumbnails', async () => {
    await deleteUserData(USER_ID, 'requestedByUser');

    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
    expect(mockClearMemoryCache).toHaveBeenCalledTimes(1);
  });

  it('keeps caching YouTube answers after Delete my data, as the person stays signed in', async () => {
    await deleteUserData(USER_ID, 'requestedByUser');
    await writeCachedEntry(USER_ID, 'subscriptions', []);

    expect(await AsyncStorage.getAllKeys()).toContain(SUBSCRIPTIONS_CACHE_KEY);
    expect(await readRememberedSignedInUser()).toBe(USER_ID);
  });

  it('stops caching answers for a disconnected account until it signs in again', async () => {
    await deleteUserData(USER_ID, 'accessEnded');
    await writeCachedEntry(USER_ID, 'subscriptions', []);

    expect(await AsyncStorage.getAllKeys()).toEqual([]);
    expect(await readRememberedSignedInUser()).toBeNull();

    await rememberSignedInUser(USER_ID);
    await writeCachedEntry(USER_ID, 'subscriptions', []);

    expect(await AsyncStorage.getAllKeys()).toContain(SUBSCRIPTIONS_CACHE_KEY);
  });

  it('keeps the record of another account that signed in since', async () => {
    await rememberSignedInUser(OTHER_USER_ID);

    await deleteUserData(USER_ID, 'accessEnded');

    expect(await readRememberedSignedInUser()).toBe(OTHER_USER_ID);
  });
});
