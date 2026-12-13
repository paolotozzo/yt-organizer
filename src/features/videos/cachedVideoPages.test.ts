import { describe, expect, it } from '@jest/globals';

import { API_DATA_REFRESH_AGE_MILLISECONDS } from '@/features/youtube/apiDataRetention';

import {
  appendVideosPage,
  fitsInVideoCache,
  hasOutdatedOlderPages,
  keepCachedOlderPages,
  MAX_CACHED_VIDEOS,
} from './cachedVideoPages';
import type { VideosPage } from './channelVideo';

const NOW = Date.parse('2026-12-13T08:00:00Z');
const HOUR = 60 * 60 * 1000;

function buildPage(
  videoIds: string[],
  nextPageToken: string | null,
  olderPagesFetchedAt?: number,
): VideosPage {
  return {
    videos: videoIds.map((videoId) => ({ videoId })) as VideosPage['videos'],
    nextPageToken,
    ...(olderPagesFetchedAt === undefined ? {} : { olderPagesFetchedAt }),
  };
}

function listVideoIds(page: VideosPage): string[] {
  return page.videos.map((video) => video.videoId);
}

describe('appendVideosPage', () => {
  it('adds the next page, skips repeats and notes when the further pages were fetched', () => {
    const appended = appendVideosPage(
      buildPage(['c', 'b'], 'page-2'),
      buildPage(['b', 'a'], null),
      NOW,
    );

    expect(listVideoIds(appended)).toEqual(['c', 'b', 'a']);
    expect(appended.nextPageToken).toBeNull();
    expect(appended.olderPagesFetchedAt).toBe(NOW);
  });

  it('keeps the time of the oldest further page', () => {
    const earlier = NOW - HOUR;
    const appended = appendVideosPage(
      buildPage(['c', 'b'], 'page-3', earlier),
      buildPage(['a'], null),
      NOW,
    );

    expect(appended.olderPagesFetchedAt).toBe(earlier);
  });
});

describe('keepCachedOlderPages', () => {
  it('puts a fresh first page on top of the saved pages', () => {
    const kept = keepCachedOlderPages(
      {
        storedAt: NOW - 2 * HOUR,
        value: buildPage(['c', 'b', 'a', 'older'], 'page-3', NOW - HOUR),
      },
      buildPage(['d', 'c', 'b'], 'page-2'),
      NOW,
    );

    expect(listVideoIds(kept)).toEqual(['d', 'c', 'b', 'a', 'older']);
    expect(kept.nextPageToken).toBe('page-3');
    // The kept videos include the cached first page, fetched before the further pages.
    expect(kept.olderPagesFetchedAt).toBe(NOW - 2 * HOUR);
  });

  it('keeps only the fresh page when the saved videos are too old to keep', () => {
    const fresh = buildPage(['d', 'c'], 'page-2');
    const kept = keepCachedOlderPages(
      {
        storedAt: NOW - API_DATA_REFRESH_AGE_MILLISECONDS,
        value: buildPage(['c', 'b', 'a'], 'page-3'),
      },
      fresh,
      NOW,
    );

    expect(kept).toBe(fresh);
  });
});

describe('hasOutdatedOlderPages', () => {
  it('flags saved further pages past the refresh age', () => {
    expect(hasOutdatedOlderPages(buildPage(['a'], null), NOW)).toBe(false);
    expect(hasOutdatedOlderPages(buildPage(['a', 'b'], null, NOW - HOUR), NOW)).toBe(false);
    expect(
      hasOutdatedOlderPages(
        buildPage(['a', 'b'], null, NOW - API_DATA_REFRESH_AGE_MILLISECONDS),
        NOW,
      ),
    ).toBe(true);
  });
});

describe('fitsInVideoCache', () => {
  it('keeps lists up to the cap', () => {
    const ids = (count: number) => Array.from({ length: count }, (_, index) => `v${index}`);

    expect(fitsInVideoCache(buildPage(ids(MAX_CACHED_VIDEOS), 'next'))).toBe(true);
    expect(fitsInVideoCache(buildPage(ids(MAX_CACHED_VIDEOS + 1), 'next'))).toBe(false);
  });
});
