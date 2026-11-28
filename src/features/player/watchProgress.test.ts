import { describe, expect, it } from '@jest/globals';

import {
  MAX_TRACKED_VIDEOS,
  createEmptyWatchProgressLibrary,
  getResumePositionSeconds,
  getWatchedFraction,
  isVideoWatched,
  markVideoWatched,
  recordWatchPosition,
  type WatchProgressLibrary,
} from './watchProgress';

const NOW = 1_700_000_000_000;
const VIDEO_ID = 'video-1';

function libraryAt(positionSeconds: number, durationSeconds = 600): WatchProgressLibrary {
  return recordWatchPosition(
    createEmptyWatchProgressLibrary(),
    VIDEO_ID,
    positionSeconds,
    durationSeconds,
    NOW,
  );
}

describe('recordWatchPosition', () => {
  it('stores the position without marking a partly seen video as watched', () => {
    const progress = libraryAt(120).progressByVideoId[VIDEO_ID];

    expect(progress).toEqual({
      positionSeconds: 120,
      durationSeconds: 600,
      watchedAt: null,
      updatedAt: NOW,
    });
  });

  it('marks the video watched once 90% of it was seen', () => {
    expect(isVideoWatched(libraryAt(540).progressByVideoId[VIDEO_ID])).toBe(true);
  });

  it('keeps a watched video watched when it is rewatched from the start', () => {
    const rewatched = recordWatchPosition(libraryAt(590), VIDEO_ID, 5, 600, NOW + 1_000);
    const progress = rewatched.progressByVideoId[VIDEO_ID];

    expect(progress?.watchedAt).toBe(NOW);
    expect(progress?.positionSeconds).toBe(5);
  });

  it('ignores impossible times', () => {
    const library = libraryAt(120);

    expect(recordWatchPosition(library, VIDEO_ID, Number.NaN, 600, NOW)).toBe(library);
    expect(recordWatchPosition(library, VIDEO_ID, -3, 600, NOW)).toBe(library);
  });

  it('drops the least recently updated videos beyond the limit', () => {
    let library = createEmptyWatchProgressLibrary();

    for (let index = 0; index <= MAX_TRACKED_VIDEOS; index += 1) {
      library = recordWatchPosition(library, `video-${index}`, 30, 600, NOW + index);
    }

    expect(Object.keys(library.progressByVideoId)).toHaveLength(MAX_TRACKED_VIDEOS);
    expect(library.progressByVideoId['video-0']).toBeUndefined();
    expect(library.progressByVideoId[`video-${MAX_TRACKED_VIDEOS}`]).toBeDefined();
  });
});

describe('markVideoWatched', () => {
  it('marks a video watched even without an earlier position', () => {
    const library = markVideoWatched(createEmptyWatchProgressLibrary(), VIDEO_ID, NOW);

    expect(isVideoWatched(library.progressByVideoId[VIDEO_ID])).toBe(true);
  });

  it('moves the position to the end, so the video starts over next time', () => {
    const progress = markVideoWatched(libraryAt(300), VIDEO_ID, NOW).progressByVideoId[VIDEO_ID];

    expect(getResumePositionSeconds(progress)).toBe(0);
  });
});

describe('getResumePositionSeconds', () => {
  it.each([
    [0, 0],
    [9, 0],
    [125.7, 125],
    [590, 0],
  ])('resumes a 600 s video seen up to %p s at %p s', (positionSeconds, expected) => {
    expect(getResumePositionSeconds(libraryAt(positionSeconds).progressByVideoId[VIDEO_ID])).toBe(
      expected,
    );
  });

  it('starts unseen videos from the beginning', () => {
    expect(getResumePositionSeconds(undefined)).toBe(0);
  });
});

describe('getWatchedFraction', () => {
  it('reports the share seen, and a full bar once watched', () => {
    expect(getWatchedFraction(libraryAt(150).progressByVideoId[VIDEO_ID])).toBe(0.25);
    expect(getWatchedFraction(libraryAt(560).progressByVideoId[VIDEO_ID])).toBe(1);
    expect(getWatchedFraction(undefined)).toBe(0);
  });
});
