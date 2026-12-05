import { describe, expect, it } from '@jest/globals';

import {
  CACHED_DESCRIPTION_MAX_LENGTH,
  shortenDescriptionForCache,
  shortenPageDescriptionsForCache,
} from './cachedVideoDescription';
import { isChannelVideo, type ChannelVideo } from './channelVideo';

function buildVideo(description?: string): ChannelVideo {
  return {
    videoId: 'video-1',
    title: 'Housing explained',
    thumbnailUrl: null,
    publishedAt: 0,
    durationSeconds: 600,
    viewCount: 10,
    liveStatus: 'none',
    ...(description === undefined ? {} : { description }),
  };
}

describe('shortenDescriptionForCache', () => {
  it('keeps short descriptions and videos without one as they are', () => {
    const shortVideo = buildVideo('A short description.');
    const videoWithoutDescription = buildVideo();

    expect(shortenDescriptionForCache(shortVideo)).toBe(shortVideo);
    expect(shortenDescriptionForCache(videoWithoutDescription)).toBe(videoWithoutDescription);
  });

  it('cuts a long description and marks it, so the player fetches the full text', () => {
    const longDescription = `Intro paragraph.\n\n${'0:00 Chapter\n'.repeat(200)}`;

    const cachedVideo = shortenDescriptionForCache(buildVideo(longDescription));

    expect(cachedVideo.description).toBe(longDescription.slice(0, CACHED_DESCRIPTION_MAX_LENGTH));
    expect(cachedVideo.isDescriptionTruncated).toBe(true);
    expect(isChannelVideo(cachedVideo)).toBe(true);
  });

  it('never splits an emoji at the cut', () => {
    const description = `${'a'.repeat(CACHED_DESCRIPTION_MAX_LENGTH - 1)}😀 and more`;

    const cachedDescription = shortenDescriptionForCache(buildVideo(description)).description;

    expect(cachedDescription).toBe('a'.repeat(CACHED_DESCRIPTION_MAX_LENGTH - 1));
  });

  it('shortens every video of a page and keeps its next page token', () => {
    const page = { videos: [buildVideo('x'.repeat(5_000))], nextPageToken: 'next' };

    const cachedPage = shortenPageDescriptionsForCache(page);

    expect(cachedPage.nextPageToken).toBe('next');
    expect(cachedPage.videos[0].description).toHaveLength(CACHED_DESCRIPTION_MAX_LENGTH);
  });
});
