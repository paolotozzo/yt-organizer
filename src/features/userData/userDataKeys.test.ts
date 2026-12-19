import { describe, expect, it } from '@jest/globals';

import { buildCacheKey } from '@/features/youtube/youtubeDataCacheKeys';

import {
  buildUserDataKey,
  findUserDataKeys,
  USER_DATA_STORES,
  type UserDataStore,
} from './userDataKeys';

const USER_ID = '1234567890';
const OTHER_USER_ID = '9876543210';
const ALL_STORES = Object.keys(USER_DATA_STORES) as UserDataStore[];

describe('buildUserDataKey', () => {
  it('keeps the keys the stores used before the registry existed', () => {
    expect(ALL_STORES.map((store) => buildUserDataKey(store, USER_ID))).toEqual([
      `folderLibrary:${USER_ID}`,
      `savedVideoLibrary:${USER_ID}`,
      `watchProgress:${USER_ID}`,
      `channelSortOrder:${USER_ID}`,
      `today:plan:${USER_ID}`,
      `today:queueHistory:${USER_ID}`,
      `topicChannelsCheckedAt:${USER_ID}`,
      `youtubeQuotaUsage:${USER_ID}`,
      `preferences:${USER_ID}`,
      `cloudSync:${USER_ID}`,
      `proAccess:${USER_ID}`,
      `proNotices:${USER_ID}`,
    ]);
  });
});

describe('findUserDataKeys', () => {
  it("finds every store, every cached entry in any cache version and older versions' leftovers", () => {
    const userKeys = [
      ...ALL_STORES.map((store) => buildUserDataKey(store, USER_ID)),
      buildCacheKey(USER_ID, 'subscriptions'),
      buildCacheKey(USER_ID, 'latestUploads', 1),
      'today:hiddenVideos',
    ];

    expect(findUserDataKeys(userKeys, USER_ID)).toEqual(userKeys);
  });

  it("leaves other accounts' data and device-wide preferences alone", () => {
    const keptKeys = [
      ...ALL_STORES.map((store) => buildUserDataKey(store, OTHER_USER_ID)),
      buildCacheKey(OTHER_USER_ID, 'subscriptions'),
      'videos:hideShorts',
      'today:budgetMinutes',
      'topicFeed:hideWatched',
      'gestureUsed:folderLongPress',
    ];

    expect(findUserDataKeys(keptKeys, USER_ID)).toEqual([]);
  });

  it('never matches an account whose id merely starts with the same digits', () => {
    const lookalikeKeys = ALL_STORES.map((store) => buildUserDataKey(store, `${USER_ID}5`));

    expect(findUserDataKeys(lookalikeKeys, USER_ID)).toEqual([]);
  });
});
