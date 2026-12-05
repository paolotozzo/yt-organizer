import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_DATA_MAX_AGE_MILLISECONDS } from '@/features/youtube/apiDataRetention';
import { InMemoryKeyValueStore } from '@/features/userData/testing/inMemoryKeyValueStore';
import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';
import { buildUserDataKey } from '@/features/userData/userDataKeys';

import {
  applyFolderMembershipChanges,
  createEmptyFolderLibrary,
  createFolder,
  setChannelPinned,
  type FolderLibrary,
} from './folderLibrary';
import { serializeFolderLibrary } from './folderLibrarySerialization';
import { loadFolderLibrary, saveFolderLibrary } from './folderLibraryStorage';
import { forgetUncheckedTopicChannels, recordTopicChannelsChecked } from './topicChannelRetention';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: jest.requireActual<
    typeof import('@/features/userData/testing/inMemoryKeyValueStore')
  >('@/features/userData/testing/inMemoryKeyValueStore').InMemoryKeyValueStore,
}));

const USER_ID = '1234567890';
const SIGNED_IN_USER_ID = '9876543210';
const NOW = 1_900_000_000_000;
const EXPIRED_AT = NOW - API_DATA_MAX_AGE_MILLISECONDS - 1;

function buildLibraryWithChannels(): FolderLibrary {
  let library = createFolder(createEmptyFolderLibrary(), { id: 'music', name: 'Music' });
  library = applyFolderMembershipChanges(library, ['UC_one', 'UC_two'], { music: 'add' });
  return setChannelPinned(library, 'music', 'UC_one', true);
}

async function readCheckedAt(userId: string): Promise<string | null> {
  return readUserDocument('topicChannelsCheckedAt', userId);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  InMemoryKeyValueStore.clearAll();
});

describe('forgetUncheckedTopicChannels', () => {
  it('empties topics unchecked for over 30 days, keeping the topics themselves', async () => {
    await saveFolderLibrary(USER_ID, buildLibraryWithChannels());
    await recordTopicChannelsChecked(USER_ID, EXPIRED_AT);

    await forgetUncheckedTopicChannels({ signedInUserId: null, now: NOW });

    const library = await loadFolderLibrary(USER_ID);
    expect(library.folders.map((folder) => folder.name)).toEqual(['Music']);
    expect(library.folders[0].pinnedChannelIds).toEqual([]);
    expect(library.folderIdsByChannelId).toEqual({});
    expect(await readCheckedAt(USER_ID)).toBe(String(NOW));
  });

  it('keeps channels checked within 30 days', async () => {
    const library = buildLibraryWithChannels();
    await saveFolderLibrary(USER_ID, library);
    await recordTopicChannelsChecked(USER_ID, NOW - API_DATA_MAX_AGE_MILLISECONDS);

    await forgetUncheckedTopicChannels({ signedInUserId: null, now: NOW });

    expect(await loadFolderLibrary(USER_ID)).toEqual(library);
  });

  it('leaves the signed-in account to the check against YouTube', async () => {
    const library = buildLibraryWithChannels();
    await saveFolderLibrary(SIGNED_IN_USER_ID, library);
    await recordTopicChannelsChecked(SIGNED_IN_USER_ID, EXPIRED_AT);

    await forgetUncheckedTopicChannels({ signedInUserId: SIGNED_IN_USER_ID, now: NOW });

    expect(await loadFolderLibrary(SIGNED_IN_USER_ID)).toEqual(library);
  });

  it('starts the 30 days now for topics saved before the check existed', async () => {
    const library = buildLibraryWithChannels();
    await saveFolderLibrary(USER_ID, library);

    await forgetUncheckedTopicChannels({ signedInUserId: null, now: NOW });

    expect(await loadFolderLibrary(USER_ID)).toEqual(library);
    expect(await readCheckedAt(USER_ID)).toBe(String(NOW));
  });

  it('also finds topics an older version left in AsyncStorage', async () => {
    await AsyncStorage.setItem(
      buildUserDataKey('folderLibrary', USER_ID),
      serializeFolderLibrary(buildLibraryWithChannels()),
    );
    await writeUserDocument('topicChannelsCheckedAt', USER_ID, String(EXPIRED_AT));

    await forgetUncheckedTopicChannels({ signedInUserId: null, now: NOW });

    expect((await loadFolderLibrary(USER_ID)).folderIdsByChannelId).toEqual({});
  });
});

describe('recordTopicChannelsChecked', () => {
  it('never moves the check back to an older list', async () => {
    await recordTopicChannelsChecked(USER_ID, NOW);
    await recordTopicChannelsChecked(USER_ID, NOW - 1000);

    expect(await readCheckedAt(USER_ID)).toBe(String(NOW));
  });
});
