import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { InMemoryKeyValueStore } from '@/features/userData/testing/inMemoryKeyValueStore';
import { buildUserDataKey } from '@/features/userData/userDataKeys';

import { loadWatchProgressLibrary } from './watchProgressStorage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: jest.requireActual<
    typeof import('@/features/userData/testing/inMemoryKeyValueStore')
  >('@/features/userData/testing/inMemoryKeyValueStore').InMemoryKeyValueStore,
}));

const USER_ID = '1234567890';
const userDataDatabase = new InMemoryKeyValueStore('userData.db');

const OLD_DETAILS = {
  title: 'Video',
  thumbnailUrl: null,
  publishedAt: 1_700_000_000_000,
  durationSeconds: 600,
  viewCount: 10,
  liveStatus: 'none',
  channelId: 'UCchannel',
  channelTitle: 'Channel',
  channelThumbnailUrl: null,
};

beforeEach(async () => {
  await AsyncStorage.clear();
  InMemoryKeyValueStore.clearAll();
});

describe('loadWatchProgressLibrary', () => {
  it('dates details stored without fetchedAt to their last progress, keeping positions', async () => {
    const storedValue = {
      schemaVersion: 1,
      library: {
        progressByVideoId: {
          played: { positionSeconds: 120, durationSeconds: 600, watchedAt: null, updatedAt: 42 },
        },
        videoDetailsById: {
          played: { ...OLD_DETAILS, videoId: 'played' },
          peeked: { ...OLD_DETAILS, videoId: 'peeked' },
        },
      },
    };
    await userDataDatabase.setItem(
      buildUserDataKey('watchProgress', USER_ID),
      JSON.stringify(storedValue),
    );

    const library = await loadWatchProgressLibrary(USER_ID);

    expect(library.progressByVideoId.played.positionSeconds).toBe(120);
    expect(library.videoDetailsById.played.fetchedAt).toBe(42);
    expect(library.videoDetailsById.peeked.fetchedAt).toBe(0);
  });
});
