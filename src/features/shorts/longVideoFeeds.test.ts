import { describe, expect, it } from "@jest/globals";

import type { ChannelVideo } from "@/features/videos/channelVideo";

import {
  addLongVideos,
  findShortsHeavyChannelIds,
  mapLongVideoFeedIds,
} from "./longVideoFeeds";

function feedVideo(
  videoId: string,
  publishedAt: number,
  isLinkedAsShort = false,
): ChannelVideo {
  return {
    videoId,
    title: videoId,
    thumbnailUrl: null,
    publishedAt,
    durationSeconds: null,
    viewCount: null,
    liveStatus: "none",
    ...(isLinkedAsShort ? { isLinkedAsShort } : {}),
  };
}

describe("findShortsHeavyChannelIds", () => {
  it("picks the channels whose feed is mostly Shorts", () => {
    const videosByChannelId = new Map([
      [
        "UCshorts",
        [
          feedVideo("s1", 3, true),
          feedVideo("s2", 2, true),
          feedVideo("v1", 1),
        ],
      ],
      ["UCmixed", [feedVideo("s3", 2, true), feedVideo("v2", 1)]],
      ["UCvideos", [feedVideo("v3", 1)]],
      ["UCempty", []],
    ]);

    expect(
      findShortsHeavyChannelIds(
        ["UCshorts", "UCmixed", "UCvideos", "UCempty", "UCunread"],
        videosByChannelId,
      ),
    ).toEqual(["UCshorts"]);
  });
});

describe("mapLongVideoFeedIds", () => {
  it("maps each channel to its long-video playlist's feed", () => {
    expect([...mapLongVideoFeedIds(["UCabc", "not-a-channel"])]).toEqual([
      ["UCabc", "UULFabc"],
    ]);
  });
});

describe("addLongVideos", () => {
  it("adds the long videos to the channel's uploads, newest first and each once", () => {
    const uploads = new Map([
      ["UCabc", [feedVideo("short", 3, true), feedVideo("both", 2)]],
      ["UCother", [feedVideo("other", 5)]],
    ]);
    const videosByFeedId = new Map([
      ["UULFabc", [feedVideo("both", 2), feedVideo("old", 1)]],
    ]);

    const combined = addLongVideos(
      uploads,
      new Map([["UCabc", "UULFabc"]]),
      videosByFeedId,
    );

    expect(combined.get("UCabc")?.map((video) => video.videoId)).toEqual([
      "short",
      "both",
      "old",
    ]);
    expect(combined.get("UCother")).toBe(uploads.get("UCother"));
  });

  it("keeps the uploads as they are while the long-video feed has nothing", () => {
    const uploads = new Map([["UCabc", [feedVideo("short", 3, true)]]]);

    expect(
      addLongVideos(uploads, new Map([["UCabc", "UULFabc"]]), new Map()).get(
        "UCabc",
      ),
    ).toBe(uploads.get("UCabc"));
    expect(addLongVideos(uploads, new Map(), new Map())).toBe(uploads);
  });
});
