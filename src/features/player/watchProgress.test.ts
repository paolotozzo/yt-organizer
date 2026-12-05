import { describe, expect, it } from '@jest/globals';

import {
  CONTINUE_WATCHING_MAX_AGE_MILLISECONDS,
  MAX_TRACKED_VIDEOS,
  createEmptyWatchProgressLibrary,
  getResumePositionSeconds,
  getWatchedFraction,
  isVideoWatched,
  listUnfinishedVideos,
  markVideoWatched,
  recordWatchPosition,
  rememberVideoDetails,
  removeFromContinueWatching,
  type WatchProgressLibrary,
} from './watchProgress';
import type { QueuedVideo } from './WatchQueueProvider';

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

function buildQueuedVideo(videoId: string): QueuedVideo {
  return {
    videoId,
    title: `Video ${videoId}`,
    thumbnailUrl: null,
    publishedAt: NOW,
    durationSeconds: 600,
    viewCount: null,
    liveStatus: 'none',
    description: 'A long description that is not worth storing',
    channelId: 'channel',
    channelTitle: 'Channel',
    channelThumbnailUrl: null,
  };
}

function playVideo(
  library: WatchProgressLibrary,
  videoId: string,
  positionSeconds: number,
  time: number,
): WatchProgressLibrary {
  return recordWatchPosition(
    rememberVideoDetails(library, buildQueuedVideo(videoId), time),
    videoId,
    positionSeconds,
    600,
    time,
  );
}

describe('listUnfinishedVideos', () => {
  it('lists started, unfinished videos with their details, most recently played first', () => {
    let library = playVideo(createEmptyWatchProgressLibrary(), 'older', 60, NOW);
    library = playVideo(library, 'newer', 60, NOW + 1);
    library = playVideo(library, 'finished', 590, NOW + 2);
    // Played before details were remembered.
    library = recordWatchPosition(library, 'unknown', 60, 600, NOW + 3);

    const unfinished = listUnfinishedVideos(library, NOW + 4);

    expect(unfinished.map(({ video }) => video.videoId)).toEqual(['newer', 'older']);
    expect(unfinished[0].video).not.toHaveProperty('description');
  });

  it('leaves out videos not played for 30 days', () => {
    let library = playVideo(createEmptyWatchProgressLibrary(), 'stale', 60, NOW);
    library = playVideo(library, 'recent', 60, NOW + 1);

    const later = NOW + CONTINUE_WATCHING_MAX_AGE_MILLISECONDS + 1;

    expect(listUnfinishedVideos(library, later).map(({ video }) => video.videoId)).toEqual([
      'recent',
    ]);
  });

  it('hides a removed video until it is played again, keeping its position', () => {
    let library = playVideo(createEmptyWatchProgressLibrary(), 'removed', 60, NOW);
    library = removeFromContinueWatching(library, 'removed', NOW + 1);

    expect(listUnfinishedVideos(library, NOW + 2)).toEqual([]);
    expect(library.progressByVideoId.removed.positionSeconds).toBe(60);

    library = playVideo(library, 'removed', 70, NOW + 3);

    expect(listUnfinishedVideos(library, NOW + 4)).toHaveLength(1);
    expect(library.removedFromContinueWatchingAt).toEqual({});
  });

  it('forgets details of opened videos once another video records progress', () => {
    let library = rememberVideoDetails(createEmptyWatchProgressLibrary(), buildQueuedVideo('peek'), NOW);
    library = rememberVideoDetails(library, buildQueuedVideo('watched'), NOW);
    library = recordWatchPosition(library, 'watched', 60, 600, NOW);

    expect(Object.keys(library.videoDetailsById)).toEqual(['watched']);
  });
});
