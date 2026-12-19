import { describe, expect, it } from "@jest/globals";

import {
  buildChannelUploadsFeedUrl,
  buildUploadsFeedUrl,
  parseFeedVideos,
} from "./channelUploadsFeed";

describe("buildChannelUploadsFeedUrl", () => {
  it("points at the public feed of the channel", () => {
    expect(buildChannelUploadsFeedUrl("UCabc_123")).toBe(
      "https://www.youtube.com/feeds/videos.xml?channel_id=UCabc_123",
    );
  });
});

describe("buildUploadsFeedUrl", () => {
  it("reads a channel id as a channel feed and an upload playlist id as a playlist feed", () => {
    expect(buildUploadsFeedUrl("UCabc")).toBe(
      buildChannelUploadsFeedUrl("UCabc"),
    );
    expect(buildUploadsFeedUrl("UULFabc")).toBe(
      "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFabc",
    );
  });
});

describe("parseFeedVideos", () => {
  const feed = `<feed>
  <published>2010-03-04T05:06:07+00:00</published>
  <entry>
    <yt:videoId>older</yt:videoId>
    <title>Tom &amp; Jerry&#39;s &quot;best&quot; &#x1F600;</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=older"/>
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
    <link rel="alternate" href="https://www.youtube.com/shorts/newer"/>
    <published>2026-11-27T08:30:00+00:00</published>
  </entry>
</feed>`;

  it("reads every entry, newest first, with decoded text", () => {
    const [newer, older] = parseFeedVideos(feed);

    expect(newer.videoId).toBe("newer");
    expect(older).toEqual({
      videoId: "older",
      publishedAt: Date.parse("2026-11-20T10:00:00Z"),
      title: 'Tom & Jerry\'s "best" 😀',
      thumbnailUrl: "https://i1.ytimg.com/vi/older/hqdefault.jpg",
      durationSeconds: null,
      viewCount: 4567,
      liveStatus: "none",
      description: "Line one\nLine <two>",
    });
  });

  it("leaves out what an entry does not have", () => {
    const newer = parseFeedVideos(feed)[0];

    expect(newer.thumbnailUrl).toBeNull();
    expect(newer.viewCount).toBeNull();
    expect(newer).not.toHaveProperty("description");
  });

  it("marks the entries YouTube links to its Shorts player", () => {
    const [newer, older] = parseFeedVideos(feed);

    expect(newer.isLinkedAsShort).toBe(true);
    expect(older).not.toHaveProperty("isLinkedAsShort");
  });

  it("skips entries whose date cannot be read", () => {
    const feedWithBadDate = feed.replace(
      "2026-11-27T08:30:00+00:00",
      "not a date",
    );

    expect(
      parseFeedVideos(feedWithBadDate).map((video) => video.videoId),
    ).toEqual(["older"]);
  });
});
