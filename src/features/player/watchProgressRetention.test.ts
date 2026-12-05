import { describe, expect, it } from '@jest/globals';

import type { CurrentVideoDetails } from '@/features/videos/currentVideoDetailsApi';

import {
  MAX_TRACKED_VIDEOS,
  type WatchedVideoDetails,
  type WatchProgress,
  type WatchProgressLibrary,
} from './watchProgress';
import {
  applyRefreshedWatchedVideoDetails,
  expireWatchedVideoDetails,
  findWatchedVideoIdsToRefresh,
} from './watchProgressRetention';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_900_000_000_000;

function progress(updatedDaysAgo = 1): WatchProgress {
  return {
    positionSeconds: 120,
    durationSeconds: 600,
    watchedAt: null,
    updatedAt: NOW - updatedDaysAgo * DAY,
  };
}

function details(videoId: string, fetchedDaysAgo: number): WatchedVideoDetails {
  return {
    videoId,
    title: `Old title ${videoId}`,
    thumbnailUrl: null,
    publishedAt: 1_700_000_000_000,
    durationSeconds: 600,
    viewCount: 10,
    liveStatus: 'none',
    channelId: 'UCchannel',
    channelTitle: 'Channel',
    channelThumbnailUrl: null,
    fetchedAt: NOW - fetchedDaysAgo * DAY,
  };
}

function currentDetails(videoId: string): CurrentVideoDetails {
  return {
    ...details(videoId, 0),
    title: `New title ${videoId}`,
    description: 'Not kept',
    likeCount: 3,
    commentCount: 1,
  };
}

function libraryWithDetails(fetchedDaysAgoByVideoId: Record<string, number>): WatchProgressLibrary {
  const videoIds = Object.keys(fetchedDaysAgoByVideoId);

  return {
    progressByVideoId: Object.fromEntries(videoIds.map((videoId) => [videoId, progress()])),
    videoDetailsById: Object.fromEntries(
      videoIds.map((videoId) => [videoId, details(videoId, fetchedDaysAgoByVideoId[videoId])]),
    ),
    removedFromContinueWatchingAt: {},
  };
}

describe('findWatchedVideoIdsToRefresh', () => {
  it('asks again for details that are 25 days old or more', () => {
    const library = libraryWithDetails({ fresh: 10, due: 25, older: 29 });

    expect(findWatchedVideoIdsToRefresh(library, NOW)).toEqual(['due', 'older']);
  });
});

describe('applyRefreshedWatchedVideoDetails', () => {
  it('stores the current details, keeps the position and drops gone videos', () => {
    const library = libraryWithDetails({ refreshed: 26, gone: 27, untouched: 2 });

    const refreshed = applyRefreshedWatchedVideoDetails(
      library,
      new Map([['refreshed', currentDetails('refreshed')]]),
      ['refreshed', 'gone'],
      NOW,
    );

    expect(refreshed.videoDetailsById.refreshed).toEqual({
      ...details('refreshed', 0),
      title: 'New title refreshed',
    });
    expect(refreshed.videoDetailsById.gone).toBeUndefined();
    expect(refreshed.videoDetailsById.untouched).toBe(library.videoDetailsById.untouched);
    expect(refreshed.progressByVideoId).toEqual(library.progressByVideoId);
  });
});

describe('expireWatchedVideoDetails', () => {
  it('drops details older than 30 days and keeps every position', () => {
    const library = libraryWithDetails({ expired: 31, kept: 30 });

    const expired = expireWatchedVideoDetails(library, NOW);

    expect(Object.keys(expired.videoDetailsById)).toEqual(['kept']);
    expect(expired.progressByVideoId).toEqual(library.progressByVideoId);
  });

  it(`keeps only the ${MAX_TRACKED_VIDEOS} most recently played videos`, () => {
    const progressByVideoId = Object.fromEntries(
      Array.from({ length: MAX_TRACKED_VIDEOS + 5 }, (_, index) => [
        `video-${index}`,
        progress(index),
      ]),
    );
    const library: WatchProgressLibrary = {
      progressByVideoId,
      videoDetailsById: { 'video-0': details('video-0', 1), 'video-204': details('video-204', 1) },
      removedFromContinueWatchingAt: { 'video-204': NOW },
    };

    const expired = expireWatchedVideoDetails(library, NOW);

    expect(Object.keys(expired.progressByVideoId)).toHaveLength(MAX_TRACKED_VIDEOS);
    expect(expired.progressByVideoId['video-204']).toBeUndefined();
    expect(Object.keys(expired.videoDetailsById)).toEqual(['video-0']);
    expect(expired.removedFromContinueWatchingAt).toEqual({});
  });

  it('keeps the details of a video opened but not played yet', () => {
    const library: WatchProgressLibrary = {
      progressByVideoId: {},
      videoDetailsById: { opened: details('opened', 0) },
      removedFromContinueWatchingAt: {},
    };

    expect(expireWatchedVideoDetails(library, NOW)).toBe(library);
  });

  it('returns the same library when nothing changed, so nothing is saved again', () => {
    const library = libraryWithDetails({ fresh: 3 });

    expect(expireWatchedVideoDetails(library, NOW)).toBe(library);
  });
});
