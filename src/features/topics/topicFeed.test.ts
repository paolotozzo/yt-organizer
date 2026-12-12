import { describe, expect, it } from '@jest/globals';

import type { ShortsVerdict } from '@/features/shorts/shortsClassifier';
import type { ChannelVideo } from '@/features/videos/channelVideo';

import {
  countRecentUnwatched,
  findTopicCoverVideo,
  RECENT_UPLOAD_AGE_MILLISECONDS,
  filterTopicFeed,
  mergeChannelVideos,
  type TopicVideo,
} from './topicFeed';

const NOW = Date.parse('2026-11-29T12:00:00Z');
const HOUR = 60 * 60 * 1000;

function buildVideo(videoId: string, hoursAgo: number): ChannelVideo {
  return {
    videoId,
    title: `Video ${videoId}`,
    thumbnailUrl: null,
    publishedAt: NOW - hoursAgo * HOUR,
    durationSeconds: null,
    viewCount: null,
    liveStatus: 'none',
  };
}

function videoIdsOf(videos: readonly TopicVideo[]): string[] {
  return videos.map((video) => video.videoId);
}

describe('mergeChannelVideos', () => {
  it('merges the channels into one list, newest first, tagged with their channel', () => {
    const videosByChannelId = new Map([
      ['tech', [buildVideo('t1', 1), buildVideo('t2', 30)]],
      ['news', [buildVideo('n1', 5)]],
    ]);

    const merged = mergeChannelVideos(['tech', 'news'], videosByChannelId);

    expect(videoIdsOf(merged)).toEqual(['t1', 'n1', 't2']);
    expect(merged[1].channelId).toBe('news');
  });

  it('lists a video shared by two feeds once, under the first channel', () => {
    const videosByChannelId = new Map([
      ['host', [buildVideo('collab', 2)]],
      ['guest', [buildVideo('collab', 2)]],
    ]);

    const merged = mergeChannelVideos(['host', 'guest'], videosByChannelId);

    expect(merged).toHaveLength(1);
    expect(merged[0].channelId).toBe('host');
  });

  it('skips channels whose feed has not loaded and ignores channels outside the topic', () => {
    const videosByChannelId = new Map([['other', [buildVideo('o1', 1)]]]);

    expect(mergeChannelVideos(['tech'], videosByChannelId)).toEqual([]);
  });
});

describe('filterTopicFeed', () => {
  const feed = mergeChannelVideos(
    ['tech', 'news'],
    new Map([
      ['tech', [buildVideo('t1', 1), buildVideo('t2', 2)]],
      ['news', [buildVideo('n1', 3)]],
    ]),
  );
  const isWatched = (videoId: string) => videoId === 't1';

  it('keeps everything with no filter', () => {
    expect(videoIdsOf(filterTopicFeed(feed, { channelId: null, hideWatched: false }, isWatched))).toEqual(
      ['t1', 't2', 'n1'],
    );
  });

  it('keeps one channel and drops watched videos together', () => {
    expect(videoIdsOf(filterTopicFeed(feed, { channelId: 'tech', hideWatched: true }, isWatched))).toEqual(
      ['t2'],
    );
  });
});

describe('countRecentUnwatched', () => {
  it('counts unwatched uploads from the last week', () => {
    const lastWeekInHours = RECENT_UPLOAD_AGE_MILLISECONDS / HOUR;
    const videos = [buildVideo('new', 1), buildVideo('seen', 2), buildVideo('old', lastWeekInHours + 1)];
    const feed = mergeChannelVideos(['tech'], new Map([['tech', videos]]));

    expect(countRecentUnwatched(feed, NOW, (videoId) => videoId === 'seen')).toBe(1);
  });
});

describe('findTopicCoverVideo', () => {
  const feed = mergeChannelVideos(
    ['tech'],
    new Map([['tech', [buildVideo('first', 1), buildVideo('second', 2), buildVideo('third', 3)]]]),
  );

  function findCoverId(verdicts: ShortsVerdict[], isCheckingLengths = false) {
    const verdictByVideoId = new Map(feed.map((video, index) => [video.videoId, verdicts[index]]));
    const cover = findTopicCoverVideo(
      feed,
      (video) => verdictByVideoId.get(video.videoId) ?? 'unknown',
      isCheckingLengths,
    );
    return cover?.videoId ?? null;
  }

  it('is the newest video that is not a Short', () => {
    expect(findCoverId(['regular', 'regular', 'regular'])).toBe('first');
    expect(findCoverId(['short', 'regular', 'regular'])).toBe('second');
    expect(findCoverId(['unknown', 'short', 'regular'])).toBe('third');
  });

  it('is never a Short, even when the topic has nothing else', () => {
    expect(findCoverId(['short', 'short', 'short'])).toBeNull();
  });

  it('is a video that cannot be told apart only once there is nothing left to wait for', () => {
    expect(findCoverId(['short', 'unknown', 'unknown'], true)).toBeNull();
    expect(findCoverId(['short', 'unknown', 'unknown'])).toBe('second');
  });
});
