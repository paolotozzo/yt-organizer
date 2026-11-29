import { describe, expect, it } from '@jest/globals';

import {
  buildChannelUploadsFeedUrl,
  findLatestUpload,
  parseFeedVideos,
} from './channelUploadsFeed';

function buildFeed(entryPublishedTimes: string[]): string {
  const entries = entryPublishedTimes
    .map(
      (publishedAt, index) => `
  <entry>
    <id>yt:video:video${index}</id>
    <yt:videoId>video${index}</yt:videoId>
    <title>Video ${index}</title>
    <published>${publishedAt}</published>
    <updated>2030-01-01T00:00:00+00:00</updated>
  </entry>`,
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
  <yt:channelId>UCabc</yt:channelId>
  <title>Some channel</title>
  <published>2010-03-04T05:06:07+00:00</published>${entries}
</feed>`;
}

describe('findLatestUpload', () => {
  it('returns the newest entry, ignoring the channel creation date', () => {
    const feed = buildFeed(['2026-11-20T10:00:00+00:00', '2026-11-27T08:30:00+00:00']);

    expect(findLatestUpload(feed)).toEqual({
      videoId: 'video1',
      publishedAt: Date.parse('2026-11-27T08:30:00Z'),
    });
  });

  it('returns null for a feed without videos', () => {
    expect(findLatestUpload(buildFeed([]))).toBeNull();
  });

  it('skips entries whose date cannot be read', () => {
    const feed = buildFeed(['not a date', '2026-11-01T00:00:00+00:00']);

    expect(findLatestUpload(feed)).toEqual({
      videoId: 'video1',
      publishedAt: Date.parse('2026-11-01T00:00:00Z'),
    });
  });
});

describe('buildChannelUploadsFeedUrl', () => {
  it('points at the public feed of the channel', () => {
    expect(buildChannelUploadsFeedUrl('UCabc_123')).toBe(
      'https://www.youtube.com/feeds/videos.xml?channel_id=UCabc_123',
    );
  });
});

describe('parseFeedVideos', () => {
  const feed = `<feed>
  <published>2010-03-04T05:06:07+00:00</published>
  <entry>
    <yt:videoId>older</yt:videoId>
    <title>Tom &amp; Jerry&#39;s &quot;best&quot; &#x1F600;</title>
    <published>2026-11-20T10:00:00+00:00</published>
    <media:group>
      <media:title>Tom &amp; Jerry</media:title>
      <media:thumbnail url="https://i1.ytimg.com/vi/older/hqdefault.jpg" width="480" height="360"/>
      <media:description>Line one
Line &lt;two&gt;</media:description>
      <media:community>
        <media:starRating count="12" average="5.00" min="1" max="5"/>
        <media:statistics views="4567"/>
      </media:community>
    </media:group>
  </entry>
  <entry>
    <yt:videoId>newer</yt:videoId>
    <title>Second</title>
    <published>2026-11-27T08:30:00+00:00</published>
  </entry>
</feed>`;

  it('reads every entry, newest first, with decoded text', () => {
    const [newer, older] = parseFeedVideos(feed);

    expect(newer.videoId).toBe('newer');
    expect(older).toEqual({
      videoId: 'older',
      publishedAt: Date.parse('2026-11-20T10:00:00Z'),
      title: 'Tom & Jerry\'s "best" 😀',
      thumbnailUrl: 'https://i1.ytimg.com/vi/older/hqdefault.jpg',
      durationSeconds: null,
      viewCount: 4567,
      liveStatus: 'none',
      description: 'Line one\nLine <two>',
    });
  });

  it('leaves out what an entry does not have', () => {
    const newer = parseFeedVideos(feed)[0];

    expect(newer.thumbnailUrl).toBeNull();
    expect(newer.viewCount).toBeNull();
    expect(newer).not.toHaveProperty('description');
  });
});
