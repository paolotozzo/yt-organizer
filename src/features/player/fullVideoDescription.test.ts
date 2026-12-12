import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { ChannelVideo } from '@/features/videos/channelVideo';
import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import { fetchFullDescription, getRememberedFullDescription } from './fullVideoDescription';
import { parseVideoChapters } from './videoChapters';

jest.mock('@/features/youtube/youtubeApiClient', () => ({ fetchYoutubeResource: jest.fn() }));

const getFeedNow = jest.fn<() => Promise<ChannelVideo[] | null>>();
const mockFetchYoutubeResource = jest.mocked(fetchYoutubeResource);
const sources = { getFeedNow, getAccessToken: async () => 'token' };

/** Chapters sit far past the length kept in the cache, as they often do. */
const FULL_DESCRIPTION = `${'About this video. '.repeat(30)}\n\n0:00 Intro\n1:30 Main part\n5:00 Outro`;

function buildFeedVideo(videoId: string, description: string) {
  return {
    videoId,
    title: 'Video',
    thumbnailUrl: null,
    publishedAt: 0,
    durationSeconds: null,
    viewCount: null,
    liveStatus: 'none' as const,
    description,
  };
}

beforeEach(() => {
  getFeedNow.mockReset();
  mockFetchYoutubeResource.mockReset();
});

describe('fetchFullDescription', () => {
  it('reads the free feed first, so no quota is spent, and keeps the chapters', async () => {
    getFeedNow.mockResolvedValue([buildFeedVideo('video-feed', FULL_DESCRIPTION)]);

    const description = await fetchFullDescription('video-feed', 'UC_channel', sources);

    expect(description).toBe(FULL_DESCRIPTION);
    expect(mockFetchYoutubeResource).not.toHaveBeenCalled();
    expect(getRememberedFullDescription('video-feed')).toBe(FULL_DESCRIPTION);
    expect(parseVideoChapters(description ?? '', 600).map((chapter) => chapter.title)).toEqual([
      'Intro',
      'Main part',
      'Outro',
    ]);
  });

  it('asks videos.list for a video the feed no longer lists', async () => {
    getFeedNow.mockResolvedValue([buildFeedVideo('newer-video', 'Other')]);
    mockFetchYoutubeResource.mockResolvedValue({
      items: [{ snippet: { description: FULL_DESCRIPTION } }],
    });

    expect(await fetchFullDescription('video-old', 'UC_channel', sources)).toBe(
      FULL_DESCRIPTION,
    );
    expect(mockFetchYoutubeResource).toHaveBeenCalledWith('token', 'videos', {
      part: 'snippet',
      id: 'video-old',
      maxResults: '1',
    });
  });

  it('falls back to videos.list when the feed fails, and returns null when nobody has it', async () => {
    getFeedNow.mockResolvedValue(null);
    mockFetchYoutubeResource.mockResolvedValue({ items: [] });

    expect(await fetchFullDescription('video-gone', 'UC_channel', sources)).toBeNull();
    expect(getRememberedFullDescription('video-gone')).toBeUndefined();
  });
});
