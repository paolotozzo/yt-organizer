import { describe, expect, it } from '@jest/globals';

import type { VideosPage } from './channelVideo';
import { mergeNewerFirstPage } from './mergeNewerFirstPage';

function buildPage(videoIds: string[], nextPageToken: string | null): VideosPage {
  return {
    videos: videoIds.map((videoId) => ({ videoId })) as VideosPage['videos'],
    nextPageToken,
  };
}

function listVideoIds(page: VideosPage): string[] {
  return page.videos.map((video) => video.videoId);
}

describe('mergeNewerFirstPage', () => {
  it('adds new videos on top and keeps the further pages already loaded', () => {
    const merged = mergeNewerFirstPage(
      buildPage(['c', 'b', 'a', 'older-1', 'older-2'], 'page-3'),
      buildPage(['d', 'c', 'b'], 'page-2'),
    );

    expect(listVideoIds(merged)).toEqual(['d', 'c', 'b', 'a', 'older-1', 'older-2']);
    expect(merged.nextPageToken).toBe('page-3');
  });

  it('drops a video that is gone from the newer page', () => {
    const merged = mergeNewerFirstPage(
      buildPage(['c', 'deleted', 'a', 'older'], 'page-3'),
      buildPage(['c', 'a'], 'page-2'),
    );

    expect(listVideoIds(merged)).toEqual(['c', 'a', 'older']);
  });

  it('keeps only the newer page when videos between the two would be missing', () => {
    const newerPage = buildPage(['z', 'y'], 'page-2');

    expect(mergeNewerFirstPage(buildPage(['b', 'a'], null), newerPage)).toBe(newerPage);
  });
});
