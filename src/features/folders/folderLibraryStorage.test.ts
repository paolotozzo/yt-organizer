import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { InMemoryKeyValueStore } from '@/features/userData/testing/inMemoryKeyValueStore';
import { buildUserDataKey } from '@/features/userData/userDataKeys';

import type { FolderLibrary } from './folderLibrary';
import { loadFolderLibrary, saveFolderLibrary } from './folderLibraryStorage';
import { serializeFolderLibrary } from './folderLibrarySerialization';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: jest.requireActual<
    typeof import('@/features/userData/testing/inMemoryKeyValueStore')
  >('@/features/userData/testing/inMemoryKeyValueStore').InMemoryKeyValueStore,
}));

const USER_ID = '1234567890';
const LEGACY_KEY = buildUserDataKey('folderLibrary', USER_ID);
const userDataDatabase = new InMemoryKeyValueStore('userData.db');

const LIBRARY: FolderLibrary = {
  folders: [{ id: 'folder-1', name: 'Tech', isPinned: true, pinnedChannelIds: ['channel-a'] }],
  folderIdsByChannelId: { 'channel-a': ['folder-1'], 'channel-b': ['folder-1'] },
};

beforeEach(async () => {
  await AsyncStorage.clear();
  InMemoryKeyValueStore.clearAll();
});

describe('folder library storage', () => {
  it('keeps the topics an older version saved in AsyncStorage, moving them to the database', async () => {
    await AsyncStorage.setItem(LEGACY_KEY, serializeFolderLibrary(LIBRARY));

    expect(await loadFolderLibrary(USER_ID)).toEqual(LIBRARY);
    expect(await AsyncStorage.getItem(LEGACY_KEY)).toBeNull();
    expect(await loadFolderLibrary(USER_ID)).toEqual(LIBRARY);
  });

  it('saves to the user data database, not AsyncStorage', async () => {
    await saveFolderLibrary(USER_ID, LIBRARY);

    expect(await AsyncStorage.getAllKeys()).toEqual([]);
    expect(await userDataDatabase.getAllKeys()).toEqual([LEGACY_KEY]);
    expect(await loadFolderLibrary(USER_ID)).toEqual(LIBRARY);
  });
});
