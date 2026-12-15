import { describe, expect, it } from '@jest/globals';

import { createEmptyWatchProgressLibrary, type WatchProgressLibrary } from './watchProgress';
import { createWatchProgressCloudAdapter } from './watchProgressCloud';

const adapter = createWatchProgressCloudAdapter<never>();

describe('watch progress cloud adapter', () => {
  it('keeps removals from Continue watching and local details', () => {
    const library: WatchProgressLibrary = {
      progressByVideoId: {
        v1: { positionSeconds: 30, durationSeconds: 600, watchedAt: null, updatedAt: 100 },
      },
      videoDetailsById: {},
      removedFromContinueWatchingAt: { v1: 200 },
    };

    expect(adapter.fromDocument(adapter.toDocument(library), library)).toEqual(library);
  });

  it('keeps the most recently updated entry of each video on a first sync', () => {
    const local = adapter.toDocument({
      ...createEmptyWatchProgressLibrary(),
      progressByVideoId: {
        v1: { positionSeconds: 90, durationSeconds: 600, watchedAt: null, updatedAt: 300 },
        v2: { positionSeconds: 10, durationSeconds: 600, watchedAt: null, updatedAt: 100 },
      },
    });
    const cloud = adapter.toDocument({
      ...createEmptyWatchProgressLibrary(),
      progressByVideoId: {
        v1: { positionSeconds: 60, durationSeconds: 600, watchedAt: 50, updatedAt: 200 },
        v2: { positionSeconds: 20, durationSeconds: 600, watchedAt: null, updatedAt: 150 },
      },
    });

    const merged = adapter.fromDocument(
      adapter.mergeForFirstSync(local, cloud),
      createEmptyWatchProgressLibrary(),
    );

    expect(merged.progressByVideoId).toEqual({
      v1: { positionSeconds: 90, durationSeconds: 600, watchedAt: 50, updatedAt: 300 },
      v2: { positionSeconds: 20, durationSeconds: 600, watchedAt: null, updatedAt: 150 },
    });
  });
});
