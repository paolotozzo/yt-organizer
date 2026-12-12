import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { VIDEO_LENGTH_LOOKUP_INTERVAL_MILLISECONDS } from '@/features/youtube/freshnessPolicy';
import { YoutubeApiError } from '@/features/youtube/youtubeApiClient';

import type { VideoLengthRecord } from './videoLengthCache';
import { MAX_STORED_VIDEO_LENGTHS } from './videoLengthCache';
import { VideoLengthStore } from './videoLengthStore';

jest.mock('@/features/youtube/quotaBudgetTracker', () => ({ trySpendQuotaUnits: () => true }));

const MINUTE = 60_000;

function buildStore(record: VideoLengthRecord = {}) {
  const fetchLengths = jest.fn(
    async (videoIds: readonly string[]) =>
      new Map(
        videoIds.map((videoId) => [
          videoId,
          { durationSeconds: 60, isVerticalOrSquare: false, isMadeForKids: false },
        ]),
      ),
  );
  const saveRecord = jest.fn(async (_record: VideoLengthRecord) => {});
  const store = new VideoLengthStore({ readRecord: async () => record, saveRecord, fetchLengths });
  return { store, fetchLengths, saveRecord };
}

function buildVideoIds(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `video-${index}`);
}

async function settle() {
  await jest.advanceTimersByTimeAsync(0);
}

describe('VideoLengthStore', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('asks only for unknown videos, and once for those two screens show', async () => {
    const { store, fetchLengths } = buildStore({ known: [10, false, false, Date.now()] });

    store.watch(['known', 'new']);
    store.watch(['new']);
    await settle();
    await jest.advanceTimersByTimeAsync(MINUTE);

    expect(fetchLengths.mock.calls).toEqual([[['new']]]);
    expect([...store.getSnapshot().lengthsByVideoId.keys()].sort()).toEqual(['known', 'new']);
  });

  it('collects videos arriving one after another into one request', async () => {
    const { store, fetchLengths } = buildStore();
    store.watch(['first']);
    await settle();

    store.watch(['second']);
    store.watch(['third']);
    await settle();
    expect(fetchLengths).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(VIDEO_LENGTH_LOOKUP_INTERVAL_MILLISECONDS);
    expect(fetchLengths.mock.calls[1]).toEqual([['second', 'third']]);
  });

  it('tries failed lookups again on a recheck, but not moments after they failed', async () => {
    const { store, fetchLengths } = buildStore();
    fetchLengths.mockRejectedValueOnce(new Error('offline'));
    store.watch(['video']);
    await settle();
    expect([...store.getSnapshot().failedVideoIds]).toEqual(['video']);

    store.recheckWatched();
    await jest.advanceTimersByTimeAsync(MINUTE);
    expect(fetchLengths).toHaveBeenCalledTimes(1);

    store.recheckWatched();
    await settle();
    expect(fetchLengths).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().failedVideoIds.size).toBe(0);
  });

  it('waits longer before asking again once the quota is used up', async () => {
    const { store, fetchLengths } = buildStore();
    fetchLengths.mockRejectedValueOnce(
      new YoutubeApiError('Quota used up', { httpStatus: 403, reason: 'quotaExceeded' }),
    );
    store.watch(['video']);
    await settle();

    await jest.advanceTimersByTimeAsync(10 * MINUTE);
    store.recheckWatched();
    await settle();
    expect(fetchLengths).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(20 * MINUTE);
    store.recheckWatched();
    await settle();
    expect(fetchLengths).toHaveBeenCalledTimes(2);
  });

  it('asks once for more videos than fit on the device', async () => {
    const { store, fetchLengths, saveRecord } = buildStore();
    store.watch(buildVideoIds(MAX_STORED_VIDEO_LENGTHS + 1));
    await settle();
    await jest.advanceTimersByTimeAsync(MINUTE);

    expect(fetchLengths).toHaveBeenCalledTimes(1);
    expect(Object.keys(saveRecord.mock.calls[0][0])).toHaveLength(MAX_STORED_VIDEO_LENGTHS);
  });
});
