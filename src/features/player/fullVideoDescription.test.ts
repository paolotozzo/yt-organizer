import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { fetchVideosFromFeed } from '@/features/youtube/channelUploadsFeed';
import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import { fetchFullDescription, getRememberedFullDescription } from './fullVideoDescription';
import { parseVideoChapters } from './videoChapters';

jest.mock('@/features/youtube/channelUploadsFeed', () => ({ fetchVideosFromFeed: jest.fn() }));
jest.mock('@/features/youtube/youtubeApiClient', () => ({ fetchYoutubeResource: jest.fn() }));

const mockFetchVideosFromFeed = jest.mocked(fetchVideosFromFeed);
const mockFetchYoutubeResource = jest.mocked(fetchYoutubeResource);
const getAccessToken = async () => 'token';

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
  mockFetchVideosFromFeed.mockReset();
  mockFetchYoutubeResource.mockReset();
});

describe('fetchFullDescription', () => {
  it('reads the free feed first, so no quota is spent, and keeps the chapters', async () => {
    mockFetchVideosFromFeed.mockResolvedValue([buildFeedVideo('video-feed', FULL_DESCRIPTION)]);

    const description = await fetchFullDescription('video-feed', 'UC_channel', getAccessToken);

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
    mockFetchVideosFromFeed.mockResolvedValue([buildFeedVideo('newer-video', 'Other')]);
    mockFetchYoutubeResource.mockResolvedValue({
      items: [{ snippet: { description: FULL_DESCRIPTION } }],
    });

    expect(await fetchFullDescription('video-old', 'UC_channel', getAccessToken)).toBe(
      FULL_DESCRIPTION,
    );
    expect(mockFetchYoutubeResource).toHaveBeenCalledWith('token', 'videos', {
      part: 'snippet',
      id: 'video-old',
      maxResults: '1',
    });
  });

  it('falls back to videos.list when the feed fails, and returns null when nobody has it', async () => {
    mockFetchVideosFromFeed.mockRejectedValue(new Error('offline'));
    mockFetchYoutubeResource.mockResolvedValue({ items: [] });

    expect(await fetchFullDescription('video-gone', 'UC_channel', getAccessToken)).toBeNull();
    expect(getRememberedFullDescription('video-gone')).toBeUndefined();
  });
});
