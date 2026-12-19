import { describe, expect, it } from '@jest/globals';

import type { WatchProgress } from '@/features/player/watchProgress';
import type { TopicVideo } from '@/features/topics/topicFeed';

import {
  describePlan,
  ESTIMATED_DURATION_SECONDS,
  MAX_VIDEOS_PER_CHANNEL,
  pickPlanVideoIds,
  type PlanPickContext,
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

/** Math.random stand-in that always picks the last option (and keeps shuffles in order). */
const pickLast = () => 0.999;
const pickFirst = () => 0;

function buildContext(overrides: Partial<PlanPickContext> = {}): PlanPickContext {
  return {
    now: NOW,
    budgetSeconds: 30 * MINUTE_SECONDS,
    getProgress: () => undefined,
    durationSecondsByVideoId: new Map(),
    topicIdsByChannelId: new Map(),
    isHeldBack: () => false,
    previousPlanVideoIds: new Set(),
    random: pickLast,
    ...overrides,
  };
}

function progressLookup(
  progressByVideoId: Record<string, WatchProgress>,
): (videoId: string) => WatchProgress | undefined {
  return (videoId) => progressByVideoId[videoId];
}

describe('pickPlanVideoIds', () => {
  it('fills the budget, letting the last video run a little over', () => {
    const videos = [
      buildVideo('a', { minutes: 10 }),
      buildVideo('b', { minutes: 40 }),
      buildVideo('c', { minutes: 22 }),
      buildVideo('d', { minutes: 2 }),
    ];

    for (const random of [pickFirst, pickLast]) {
      const videoIds = pickPlanVideoIds(
        videos,
        buildContext({ budgetSeconds: 15 * MINUTE_SECONDS, random }),
      );

      // 40 and 22 minutes run too far over; 10 and 2 together leave 3 minutes, too little.
      expect([...videoIds].sort()).toEqual(['a', 'd']);
    }
  });

  it('once the queue is mostly full, prefers a video that ends it close to the budget', () => {
    // pickFirst shuffles the topic turns of these single-video channels to opener, filler, closer.
    const videos = [
      buildVideo('closer', { minutes: 7 }),
      buildVideo('opener', { minutes: 12 }),
      buildVideo('filler', { minutes: 2 }),
    ];

    const videoIds = pickPlanVideoIds(
      videos,
      buildContext({ budgetSeconds: 20 * MINUTE_SECONDS, random: pickFirst }),
    );

    // After 12 of 20 minutes, 7 lands at 19 and wins over the filler's turn.
    expect(videoIds).toEqual(['opener', 'closer']);
  });

  it('mixes several videos instead of one that fills the whole budget', () => {
    const videos = [
      buildVideo('whole-hour', { minutes: 59 }),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((videoId) => buildVideo(videoId, { minutes: 12 })),
    ];

    for (const random of [pickFirst, pickLast]) {
      const videoIds = pickPlanVideoIds(
        videos,
        buildContext({ budgetSeconds: 60 * MINUTE_SECONDS, random }),
      );

      expect(videoIds).not.toContain('whole-hour');
      expect(videoIds).toHaveLength(5);
    }
  });

  it('now and then opens the queue with one long main video', () => {
    const videos = [
      buildVideo('too-long', { minutes: 50 }),
      buildVideo('main', { minutes: 40 }),
      ...['a', 'b', 'c'].map((videoId) => buildVideo(videoId, { minutes: 10 })),
    ];

    const withMainVideo = pickPlanVideoIds(
      videos,
      buildContext({ budgetSeconds: 60 * MINUTE_SECONDS, random: pickFirst }),
    );
    const withoutMainVideo = pickPlanVideoIds(
      videos,
      buildContext({ budgetSeconds: 60 * MINUTE_SECONDS, random: pickLast }),
    );

    // 40 of 60 minutes is within the main video's share; 50 is not.
    expect(withMainVideo[0]).toBe('main');
    expect(withMainVideo).toHaveLength(3);
    expect(withoutMainVideo).not.toContain('main');
    expect(withoutMainVideo).not.toContain('too-long');
  });

  it('gives a different queue for a different random order', () => {
    const videos = ['a', 'b', 'c', 'd'].map((videoId) => buildVideo(videoId, { minutes: 10 }));

    const firstPlan = pickPlanVideoIds(videos, buildContext({ random: pickLast }));
    const secondPlan = pickPlanVideoIds(videos, buildContext({ random: pickFirst }));

    expect(firstPlan).not.toEqual(secondPlan);
    expect(secondPlan).toHaveLength(3);
  });

  it('takes turns between topics', () => {
    const videos = [
      buildVideo('tech-1', { minutes: 5 }),
      buildVideo('tech-2', { minutes: 5 }),
      buildVideo('tech-3', { minutes: 5 }),
      buildVideo('cooking-1', { minutes: 5 }),
    ];
    const topicIdsByChannelId = new Map(
      videos.map((video) => [video.channelId, [video.videoId.split('-')[0]]]),
    );

    const videoIds = pickPlanVideoIds(
      videos,
      buildContext({
        budgetSeconds: 10 * MINUTE_SECONDS,
        topicIdsByChannelId,
        random: pickFirst,
      }),
    );

    expect(videoIds).toHaveLength(2);
    expect(videoIds).toContain('cooking-1');
  });

  it('gives no channel more than two videos', () => {
    const busyChannelVideos = ['a', 'b', 'c', 'd'].map((videoId) => ({
      ...buildVideo(videoId, { minutes: 5 }),
      channelId: 'busy',
    }));

    const videoIds = pickPlanVideoIds(busyChannelVideos, buildContext());

    expect(videoIds).toHaveLength(MAX_VIDEOS_PER_CHANNEL);
  });

  it('picks newer uploads more often', () => {
    const videos = [
      { ...buildVideo('new', { hoursAgo: 2 }), channelId: 'same' },
      { ...buildVideo('old', { hoursAgo: 24 * 12 }), channelId: 'same' },
    ];
    // Just past the share of the older one when both weigh the same.
    const random = () => 0.4;

    const videoIds = pickPlanVideoIds(
      videos,
      buildContext({ budgetSeconds: 10 * MINUTE_SECONDS, random }),
    );

    expect(videoIds).toEqual(['new']);
  });

  it('rarely brings back the videos of the replaced queue', () => {
    const videos = [
      { ...buildVideo('shown-before'), channelId: 'same' },
      { ...buildVideo('fresh'), channelId: 'same' },
    ];

    const videoIds = pickPlanVideoIds(
      videos,
      buildContext({
        budgetSeconds: 10 * MINUTE_SECONDS,
        previousPlanVideoIds: new Set(['shown-before']),
        random: () => 0.2,
      }),
    );

    expect(videoIds).toEqual(['fresh']);
  });

  it('leaves out started, watched, held back, old, live and very short videos', () => {
    const live: TopicVideo = { ...buildVideo('live'), liveStatus: 'live' };
    const videoIds = pickPlanVideoIds(
      [
        buildVideo('started'),
        buildVideo('watched'),
        buildVideo('held-back'),
        buildVideo('old', { hoursAgo: 24 * 15 }),
        live,
        buildVideo('short', { minutes: null }),
        buildVideo('kept'),
        buildVideo('kept-from-last-week', { hoursAgo: 24 * 10 }),
      ],
      buildContext({
        durationSecondsByVideoId: new Map([['short', 40]]),
        isHeldBack: (videoId) => videoId === 'held-back',
        getProgress: progressLookup({
          started: {
            positionSeconds: 30,
            durationSeconds: 600,
            watchedAt: null,
            updatedAt: NOW,
          },
          watched: {
            positionSeconds: 600,
            durationSeconds: 600,
            watchedAt: NOW,
            updatedAt: NOW,
          },
        }),
      }),
    );

    expect([...videoIds].sort()).toEqual(['kept', 'kept-from-last-week']);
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
        watched: {
          positionSeconds: 720,
          durationSeconds: 720,
          watchedAt: NOW,
          updatedAt: NOW,
        },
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
