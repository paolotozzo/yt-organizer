import type { ChannelVideo } from "@/features/videos/channelVideo";

/**
 * YouTube publishes a public Atom feed of each channel's 15 newest uploads. It needs no
 * sign-in and costs no API quota, but it is not part of the official API and often fails for a
 * while. Only rssFeedClient.ts requests it.
 */
export function buildChannelUploadsFeedUrl(channelId: string): string {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
}

/**
 * The feed of a channel ("UC…") or of one of its upload playlists ("UU…", such as its
 * long videos or its Shorts, see uploadsPlaylist.ts): the feed store treats both alike.
 */
export function buildUploadsFeedUrl(feedId: string): string {
  return feedId.startsWith("UU")
    ? `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(feedId)}`
    : buildChannelUploadsFeedUrl(feedId);
}

/** The root element: YouTube sometimes answers with an HTML page instead of a feed. */
const FEED_PATTERN = /<feed[\s>]/;
const ENTRY_PATTERN = /<entry\b[\s\S]*?<\/entry>/g;
const VIDEO_ID_PATTERN = /<yt:videoId>([^<]+)<\/yt:videoId>/;
const PUBLISHED_PATTERN = /<published>([^<]+)<\/published>/;
const TITLE_PATTERN = /<title>([\s\S]*?)<\/title>/;
const THUMBNAIL_PATTERN = /<media:thumbnail\b[^>]*\burl="([^"]+)"/;
const VIEW_COUNT_PATTERN = /<media:statistics\b[^>]*\bviews="(\d+)"/;
const DESCRIPTION_PATTERN =
  /<media:description>([\s\S]*?)<\/media:description>/;
/** The entry's link opens YouTube's Shorts player ("/shorts/…") instead of "/watch?v=…". */
const SHORTS_LINK_PATTERN =
  /<link\b[^>]*\brel="alternate"[^>]*\bhref="[^"]*\/shorts\//;
const XML_ENTITY_PATTERN = /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi;

const NAMED_XML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** Whether the text is an Atom feed at all, with or without videos. */
export function isUploadsFeed(text: string): boolean {
  return FEED_PATTERN.test(text);
}

/**
 * Every video in a channel uploads feed, newest first. Only `<entry>` elements count: the feed's
 * own `<published>` is the date the channel was created. The feed has no length or live state,
 * so those stay unknown; the description, thumbnail, view count and whether YouTube links the
 * video as a Short come along for free.
 */
export function parseFeedVideos(feedXml: string): ChannelVideo[] {
  const videos: ChannelVideo[] = [];

  for (const [entryXml] of feedXml.matchAll(ENTRY_PATTERN)) {
    const video = parseEntryVideo(entryXml);

    if (video) {
      videos.push(video);
    }
  }

  return videos.sort((first, second) => second.publishedAt - first.publishedAt);
}

function parseEntryVideo(entryXml: string): ChannelVideo | null {
  const videoId = VIDEO_ID_PATTERN.exec(entryXml)?.[1]?.trim();
  const publishedAt = Date.parse(
    PUBLISHED_PATTERN.exec(entryXml)?.[1]?.trim() ?? "",
  );

  if (!videoId || Number.isNaN(publishedAt)) {
    return null;
  }

  const viewCount = VIEW_COUNT_PATTERN.exec(entryXml)?.[1];
  const description = DESCRIPTION_PATTERN.exec(entryXml)?.[1];

  return {
    videoId,
    publishedAt,
    title: decodeXmlEntities(TITLE_PATTERN.exec(entryXml)?.[1]?.trim() ?? ""),
    thumbnailUrl: THUMBNAIL_PATTERN.exec(entryXml)?.[1] ?? null,
    durationSeconds: null,
    viewCount: viewCount === undefined ? null : Number(viewCount),
    liveStatus: "none",
    ...(description === undefined
      ? {}
      : { description: decodeXmlEntities(description) }),
    ...(SHORTS_LINK_PATTERN.test(entryXml) ? { isLinkedAsShort: true } : {}),
  };
}

/** "Tom &amp; Jerry&#39;s" -> "Tom & Jerry's". */
export function decodeXmlEntities(text: string): string {
  return text.replace(XML_ENTITY_PATTERN, (entity, name: string) => {
    const lowerCaseName = name.toLowerCase();

    if (lowerCaseName.startsWith("#x")) {
      return String.fromCodePoint(Number.parseInt(lowerCaseName.slice(2), 16));
    }

    if (lowerCaseName.startsWith("#")) {
      return String.fromCodePoint(Number.parseInt(lowerCaseName.slice(1), 10));
    }

    return NAMED_XML_ENTITIES[lowerCaseName] ?? entity;
  });
}
