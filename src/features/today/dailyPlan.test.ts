import { describe, expect, it } from '@jest/globals';

import type { WatchProgress } from '@/features/player/watchProgress';
import type { TopicVideo } from '@/features/topics/topicFeed';

import {
  describePlan,
  ESTIMATED_DURATION_SECONDS,
  pickRandomPlanVideoIds,
  type RandomPlanContext,
} from './dailyPlan';

const NOW = Date.parse('2026-11-29T18:00:00Z');
const HOUR = 60 * 60 * 1000;
const MINUTE_SECONDS = 60;

function buildVideo(
  videoId: string,
  options: { hoursAgo?: number; minutes?: number | null } = {},
): TopicVideo {
  const { hoursAgo = 30, minutes = 10 } = options;

  return {
    videoId,
    channelId: `channel-${videoId}`,
    title: `Video ${videoId}`,
    thumbnailUrl: null,
    publishedAt: NOW - hoursAgo * HOUR,
    durationSeconds: minutes === null ? null : minutes * MINUTE_SECONDS,
    viewCount: null,
    liveStatus: 'none',
  };
}

/** Math.random stand-in that always picks the last remaining item, so the order reverses. */
const pickLast = () => 0.999;

function buildContext(overrides: Partial<RandomPlanContext> = {}): RandomPlanContext {
  return {
    now: NOW,
    budgetSeconds: 30 * MINUTE_SECONDS,
    getProgress: () => undefined,
    durationSecondsByVideoId: new Map(),
    random: pickLast,
    ...overrides,
  };
}

function progressLookup(
  progressByVideoId: Record<string, WatchProgress>,
): (videoId: string) => WatchProgress | undefined {
  return (videoId) => progressByVideoId[videoId];
}

describe('pickRandomPlanVideoIds', () => {
  it('takes videos in random order while they fit, letting the last run a little over', () => {
    const videoIds = pickRandomPlanVideoIds(
      [
        buildVideo('a', { minutes: 10 }),
        buildVideo('b', { minutes: 40 }),
        buildVideo('c', { minutes: 22 }),
        buildVideo('d', { minutes: 2 }),
      ],
      buildContext({ budgetSeconds: 15 * MINUTE_SECONDS }),
    );

    // With pickLast the shuffle keeps the original order: a, b, c, d.
    expect(videoIds).toEqual(['a', 'd']);
  });

  it('gives a different plan for a different random order', () => {
    const videos = ['a', 'b', 'c', 'd'].map((videoId) => buildVideo(videoId, { minutes: 10 }));
    const pickFirst = () => 0;

    const firstPlan = pickRandomPlanVideoIds(videos, buildContext({ random: pickLast }));
    const secondPlan = pickRandomPlanVideoIds(videos, buildContext({ random: pickFirst }));

    expect(firstPlan).not.toEqual(secondPlan);
    expect(secondPlan).toHaveLength(3);
  });

  it('leaves out started, watched, old, live and very short videos', () => {
    const live: TopicVideo = { ...buildVideo('live'), liveStatus: 'live' };
    const videoIds = pickRandomPlanVideoIds(
      [
        buildVideo('started'),
        buildVideo('watched'),
        buildVideo('old', { hoursAgo: 24 * 8 }),
        live,
        buildVideo('short', { minutes: null }),
        buildVideo('kept'),
      ],
      buildContext({
        durationSecondsByVideoId: new Map([['short', 40]]),
        getProgress: progressLookup({
          started: { positionSeconds: 30, durationSeconds: 600, watchedAt: null, updatedAt: NOW },
          watched: { positionSeconds: 600, durationSeconds: 600, watchedAt: NOW, updatedAt: NOW },
        }),
      }),
    );

    expect(videoIds).toEqual(['kept']);
  });
});

describe('describePlan', () => {
  it('shows the saved videos with current lengths and what was watched', () => {
    const videosById = new Map([
      ['watched', buildVideo('watched', { minutes: 12 })],
      ['unknown', buildVideo('unknown', { minutes: null })],
      ['fetched', buildVideo('fetched', { minutes: null })],
    ]);

    const plan = describePlan(
      ['watched', 'unknown', 'fetched', 'gone-from-feed'],
      videosById,
      progressLookup({
        watched: { positionSeconds: 720, durationSeconds: 720, watchedAt: NOW, updatedAt: NOW },
      }),
      new Map([['fetched', 8 * MINUTE_SECONDS]]),
    );

    expect(plan.items.map((item) => item.video.videoId)).toEqual(['watched', 'unknown', 'fetched']);
    expect(plan.items[1].durationSeconds).toBe(ESTIMATED_DURATION_SECONDS);
    expect(plan.plannedSeconds).toBe((12 + 15 + 8) * MINUTE_SECONDS);
    expect(plan.watchedSeconds).toBe(12 * MINUTE_SECONDS);
    expect(plan.hasEstimatedDurations).toBe(true);
  });
});
