import { describe, expect, it } from '@jest/globals';

import type { ChannelVideo } from '@/features/videos/channelVideo';

import { keepOnlyLongerVideos, keepOnlyShorts } from './channelUploadsSplit';

function upload(videoId: string, overrides: Partial<ChannelVideo> = {}): ChannelVideo {
  return {
    videoId,
    title: videoId,
    thumbnailUrl: null,
    publishedAt: 0,
    durationSeconds: 600,
    viewCount: null,
    liveStatus: 'none',
    isVerticalOrSquare: false,
    ...overrides,
  };
}

describe('channel uploads split', () => {
  const uploads = [
    upload('long'),
    upload('short', { durationSeconds: 40, isVerticalOrSquare: true }),
    upload('trailer', { durationSeconds: 90, isVerticalOrSquare: false }),
    upload('live', { durationSeconds: null, liveStatus: 'live' }),
  ];

  it('puts only vertical videos of up to three minutes in the Shorts tab', () => {
    expect(keepOnlyShorts(uploads).map((video) => video.videoId)).toEqual(['short']);
  });

  it('keeps everything else, live streams and short trailers included, in the Videos tab', () => {
    expect(keepOnlyLongerVideos(uploads).map((video) => video.videoId)).toEqual([
      'long',
      'trailer',
      'live',
    ]);
  });
});
