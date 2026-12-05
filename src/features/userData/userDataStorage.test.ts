import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createEmptyFolderLibrary } from '@/features/folders/folderLibrary';
import { saveFolderLibrary } from '@/features/folders/folderLibraryStorage';
import { createEmptyWatchProgressLibrary } from '@/features/player/watchProgress';
import { saveWatchProgressLibrary } from '@/features/player/watchProgressStorage';
import { deviceSavedVideoLibraryStore } from '@/features/savedLists/savedVideoLibraryStore';
import { createEmptySavedVideoLibrary } from '@/features/savedLists/savedVideoLists';
import { saveSortOrder } from '@/features/sorting/sortingStorage';
import { writeCachedEntry } from '@/features/youtube/youtubeDataCache';
import { buildCacheKey } from '@/features/youtube/youtubeDataCacheKeys';

import { buildUserDataKey, SIGNED_IN_USER_ID_KEY } from './userDataKeys';
import {
  deleteUserData,
  readRememberedSignedInUser,
  rememberSignedInUser,
} from './userDataStorage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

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

/** Saves something in every per-account store, through each store's own save function. */
async function fillEveryStore(userId: string): Promise<void> {
  await saveFolderLibrary(userId, createEmptyFolderLibrary());
  await deviceSavedVideoLibraryStore.save(userId, createEmptySavedVideoLibrary());
  await saveWatchProgressLibrary(userId, createEmptyWatchProgressLibrary());
  await saveSortOrder(userId, 'relevance');
  // Today's plan is saved by a hook, so it is written with the key it uses.
  await AsyncStorage.setItem(buildUserDataKey('todayPlan', userId), '{"videoIds":[]}');
  await writeCachedEntry(userId, 'subscriptions', []);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockClearDiskCache.mockClear();
  mockClearMemoryCache.mockClear();
  await rememberSignedInUser(USER_ID);
});

describe('deleteUserData', () => {
  it("erases every store of the account and keeps other accounts' data and preferences", async () => {
    await fillEveryStore(USER_ID);
    await fillEveryStore(OTHER_USER_ID);
    await AsyncStorage.setItem(DEVICE_PREFERENCE_KEY, 'true');
    const otherAccountKeys = (await AsyncStorage.getAllKeys()).filter((key) =>
      key.includes(OTHER_USER_ID),
    );
    expect(otherAccountKeys).toHaveLength(6);

    await deleteUserData(USER_ID, 'requestedByUser');

    expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(
      [...otherAccountKeys, DEVICE_PREFERENCE_KEY, SIGNED_IN_USER_ID_KEY].sort(),
    );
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
