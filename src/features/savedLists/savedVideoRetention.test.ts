import { describe, expect, it } from '@jest/globals';

import type { CurrentVideoDetails } from '@/features/videos/currentVideoDetailsApi';

import type { SavedVideoLibrary } from './savedVideoLists';
import {
  applyRefreshedSavedVideos,
  expireSavedVideoDetails,
  findSavedVideoIdsToRefresh,
} from './savedVideoRetention';
import { buildSavedVideo } from './savedVideoTestData';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_900_000_000_000;

function savedVideo(videoId: string, { savedDaysAgo = 40, fetchedDaysAgo = 0 } = {}) {
  return {
    ...buildSavedVideo(videoId),
    savedAt: NOW - savedDaysAgo * DAY,
    fetchedAt: NOW - fetchedDaysAgo * DAY,
  };
}

function currentDetails(videoId: string, title: string): CurrentVideoDetails {
  return {
    videoId,
    title,
    thumbnailUrl: 'https://i.ytimg.com/new.jpg',
    publishedAt: 1_700_000_000_000,
    durationSeconds: 600,
    viewCount: 5000,
    liveStatus: 'none',
    description: 'A long description that lists never store.',
    channelId: 'UCchannel',
    channelTitle: 'Renamed channel',
    channelThumbnailUrl: 'https://yt3.ggpht.com/new.jpg',
  };
}

function libraryWith(
  videos: ReturnType<typeof savedVideo>[],
  videosAwaitingDetails: { videoId: string; savedAt: number }[] = [],
): SavedVideoLibrary {
  return { lists: [{ id: 'later', name: 'Later', videos, videosAwaitingDetails }] };
}

describe('findSavedVideoIdsToRefresh', () => {
  it('asks again for details 25 days old or more and for videos waiting for details', () => {
    const library = libraryWith(
      [
        savedVideo('fresh', { fetchedDaysAgo: 24 }),
        savedVideo('due', { fetchedDaysAgo: 25 }),
        savedVideo('future', { fetchedDaysAgo: -2 }),
      ],
      [{ videoId: 'waiting', savedAt: NOW - 50 * DAY }],
    );

    expect(findSavedVideoIdsToRefresh(library, NOW)).toEqual(['due', 'future', 'waiting']);
  });

  it('asks once for a video saved to several lists', () => {
    const video = savedVideo('shared', { fetchedDaysAgo: 26 });
    const library: SavedVideoLibrary = {
      lists: [
        { id: 'one', name: 'One', videos: [video], videosAwaitingDetails: [] },
        { id: 'two', name: 'Two', videos: [video], videosAwaitingDetails: [] },
      ],
    };

    expect(findSavedVideoIdsToRefresh(library, NOW)).toEqual(['shared']);
  });
});

describe('applyRefreshedSavedVideos', () => {
  it("updates YouTube's details and keeps when the video was saved", () => {
    const library = libraryWith([savedVideo('a', { savedDaysAgo: 40, fetchedDaysAgo: 26 })]);

    const refreshed = applyRefreshedSavedVideos(
      library,
      new Map([['a', currentDetails('a', 'New title')]]),
      ['a'],
      NOW,
    );
    const [video] = refreshed.lists[0].videos;

    expect(video.title).toBe('New title');
    expect(video.channelTitle).toBe('Renamed channel');
    expect(video.channelThumbnailUrl).toBe('https://yt3.ggpht.com/new.jpg');
    expect(video.fetchedAt).toBe(NOW);
    expect(video.savedAt).toBe(NOW - 40 * DAY);
    expect(video.description).toBeUndefined();
  });

  it('removes videos YouTube no longer returns, as they are private or deleted', () => {
    const library = libraryWith(
      [savedVideo('gone', { fetchedDaysAgo: 26 }), savedVideo('untouched')],
      [{ videoId: 'goneToo', savedAt: NOW - 50 * DAY }],
    );

    const refreshed = applyRefreshedSavedVideos(library, new Map(), ['gone', 'goneToo'], NOW);

    expect(refreshed.lists[0].videos.map((video) => video.videoId)).toEqual(['untouched']);
    expect(refreshed.lists[0].videosAwaitingDetails).toEqual([]);
  });

  it('brings a waiting video back to its place by when it was saved', () => {
    const library = libraryWith(
      [savedVideo('newer', { savedDaysAgo: 1 }), savedVideo('older', { savedDaysAgo: 60 })],
      [{ videoId: 'middle', savedAt: NOW - 30 * DAY }],
    );

    const refreshed = applyRefreshedSavedVideos(
      library,
      new Map([['middle', currentDetails('middle', 'Back again')]]),
      ['middle'],
      NOW,
    );

    expect(refreshed.lists[0].videos.map((video) => video.videoId)).toEqual([
      'newer',
      'middle',
      'older',
    ]);
    expect(refreshed.lists[0].videosAwaitingDetails).toEqual([]);
  });
});

describe('expireSavedVideoDetails', () => {
  it("drops details older than 30 days and keeps the person's choice to refresh later", () => {
    const library = libraryWith([
      savedVideo('expired', { savedDaysAgo: 45, fetchedDaysAgo: 31 }),
      savedVideo('stillValid', { fetchedDaysAgo: 30 }),
    ]);

    const expired = expireSavedVideoDetails(library, NOW);

    expect(expired.lists[0].videos.map((video) => video.videoId)).toEqual(['stillValid']);
    expect(expired.lists[0].videosAwaitingDetails).toEqual([
      { videoId: 'expired', savedAt: NOW - 45 * DAY },
    ]);
  });

  it('returns the same library when nothing expired, so nothing is saved again', () => {
    const library = libraryWith([savedVideo('fresh', { fetchedDaysAgo: 3 })]);

    expect(expireSavedVideoDetails(library, NOW)).toBe(library);
  });
});
