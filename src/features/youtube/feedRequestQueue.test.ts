import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { FeedRequestQueue } from './feedRequestQueue';
import { feedRequestLimits } from './freshnessPolicy';
import type { FeedAnswer } from './rssFeedClient';

const BUSY: FeedAnswer = { kind: 'busy', retryAfterMilliseconds: null };
const { firstPauseMilliseconds, busyAnswersBeforePause, concurrentRequests } = feedRequestLimits;

function buildQueue(answer: FeedAnswer = { kind: 'feed', videos: [] }) {
  const requestFeed = jest.fn(async (_channelId: string) => answer);
  const onPause = jest.fn();
  const onResume = jest.fn();
  const queue = new FeedRequestQueue({ requestFeed, onAnswer: () => {}, onPause, onResume });
  return { queue, requestFeed, onPause, onResume };
}

function buildChannelIds(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `channel-${index}`);
}

async function settle() {
  await jest.advanceTimersByTimeAsync(0);
}

describe('FeedRequestQueue', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('requests a few feeds at a time, the ones asked for last first', async () => {
    const { queue, requestFeed } = buildQueue();

    queue.requestFirst(buildChannelIds(concurrentRequests + 2));
    expect(requestFeed).toHaveBeenCalledTimes(concurrentRequests);

    queue.requestFirst(['urgent', 'channel-0']);
    await settle();
    expect(requestFeed.mock.calls[concurrentRequests]).toEqual(['urgent']);
    expect(requestFeed).toHaveBeenCalledTimes(concurrentRequests + 3);
  });

  it('stops asking while YouTube is busy, and waits twice as long the next time', async () => {
    const { queue, requestFeed, onPause, onResume } = buildQueue(BUSY);
    const channelIds = buildChannelIds(50);

    queue.requestFirst(channelIds);
    await settle();
    expect(queue.isPaused()).toBe(true);
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(requestFeed.mock.calls.length).toBeLessThan(busyAnswersBeforePause + concurrentRequests);

    queue.requestFirst(channelIds);
    await jest.advanceTimersByTimeAsync(firstPauseMilliseconds);
    expect(onResume).toHaveBeenCalledTimes(1);

    queue.requestFirst(channelIds);
    await settle();
    await jest.advanceTimersByTimeAsync(firstPauseMilliseconds);
    expect(queue.isPaused()).toBe(true);
    await jest.advanceTimersByTimeAsync(firstPauseMilliseconds);
    expect(onResume).toHaveBeenCalledTimes(2);
  });

  it('pauses for as long as YouTube asks', async () => {
    const { queue } = buildQueue({ kind: 'busy', retryAfterMilliseconds: 600_000 });
    queue.requestFirst(buildChannelIds(10));

    await jest.advanceTimersByTimeAsync(599_000);
    expect(queue.isPaused()).toBe(true);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(queue.isPaused()).toBe(false);
  });

  it('keeps going when only channels are missing or the connection fails', async () => {
    const { queue, requestFeed } = buildQueue({ kind: 'unreachable' });
    queue.requestFirst(buildChannelIds(20));
    await settle();

    expect(requestFeed).toHaveBeenCalledTimes(20);
    expect(queue.isPaused()).toBe(false);
  });
});
