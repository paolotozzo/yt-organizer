import { describe, expect, it, jest } from '@jest/globals';

import { youtubeCacheEntryNames } from '@/features/youtube/freshnessPolicy';
import { buildCacheKey } from '@/features/youtube/youtubeDataCacheKeys';

import { findUnusedChannelFeedKeys, wasSavedBeforeShortsLinks } from './channelFeedVideosLoader';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const USER_ID = '1234567890';
const OTHER_USER_ID = '9876543210';

function feedKey(userId: string, channelId: string): string {
  return buildCacheKey(userId, youtubeCacheEntryNames.channelFeedVideos(channelId));
}

describe('findUnusedChannelFeedKeys', () => {
  it('finds the feeds of channels in no topic, and nothing else', () => {
    const storedKeys = [
      feedKey(USER_ID, 'UC_in_topic'),
      feedKey(USER_ID, 'UC_removed'),
      feedKey(OTHER_USER_ID, 'UC_removed'),
      buildCacheKey(USER_ID, youtubeCacheEntryNames.channelVideos('UC_removed')),
      buildCacheKey(USER_ID, youtubeCacheEntryNames.subscriptions),
      'folderLibrary:1234567890',
      'videos:hideShorts',
    ];

    expect(findUnusedChannelFeedKeys(storedKeys, USER_ID, new Set(['UC_in_topic']))).toEqual([
      feedKey(USER_ID, 'UC_removed'),
    ]);
  });

  it('finds every feed of the user when no channel is in a topic', () => {
    const storedKeys = [feedKey(USER_ID, 'UC_a'), feedKey(USER_ID, 'UC_b')];

    expect(findUnusedChannelFeedKeys(storedKeys, USER_ID, new Set())).toEqual(storedKeys);
  });
});

describe('wasSavedBeforeShortsLinks', () => {
  const video = {
    videoId: 'video',
    title: 'Video',
    thumbnailUrl: null,
    publishedAt: 1,
    durationSeconds: null,
    viewCount: null,
    liveStatus: 'none' as const,
  };

  it('tells feeds saved before the Shorts links were read from those saved since', () => {
    expect(wasSavedBeforeShortsLinks({ storedAt: 1, value: [video] })).toBe(true);
    expect(
      wasSavedBeforeShortsLinks({ storedAt: 1, value: [{ ...video, isLinkedAsShort: false }] }),
    ).toBe(false);
    expect(wasSavedBeforeShortsLinks({ storedAt: 1, value: [] })).toBe(false);
  });
});
