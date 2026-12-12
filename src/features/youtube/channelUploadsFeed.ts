import { monitoredFetch } from '@/features/network/monitoredFetch';
import type { ChannelVideo } from '@/features/videos/channelVideo';

/**
 * YouTube publishes a public Atom feed of each channel's 15 newest uploads. It needs no
 * sign-in and costs no API quota, but it is not part of the official API, so callers should
 * fall back to the Data API when it fails.
 */
export function buildChannelUploadsFeedUrl(channelId: string): string {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
}

/**
 * Pauses before each retry of a failed feed request. The feeds often answer 503 for a few
 * seconds at a time ("try again in 30 seconds"), so one quick retry is not enough, while a
 * longer wait still costs no quota.
 */
const FEED_RETRY_DELAYS_MS: readonly number[] = [2_000, 6_000];

export type FeedRequestOptions = {
  /** Pauses before each retry of a failed request; none for a single try. */
  retryDelaysMs?: readonly number[];
};

/** The newest video in a channel's uploads feed. */
export type FeedUpload = {
  videoId: string;
  /** Publish time in epoch milliseconds. */
  publishedAt: number;
};

const ENTRY_PATTERN = /<entry\b[\s\S]*?<\/entry>/g;
const VIDEO_ID_PATTERN = /<yt:videoId>([^<]+)<\/yt:videoId>/;
const PUBLISHED_PATTERN = /<published>([^<]+)<\/published>/;
const TITLE_PATTERN = /<title>([\s\S]*?)<\/title>/;
const THUMBNAIL_PATTERN = /<media:thumbnail\b[^>]*\burl="([^"]+)"/;
const VIEW_COUNT_PATTERN = /<media:statistics\b[^>]*\bviews="(\d+)"/;
const DESCRIPTION_PATTERN = /<media:description>([\s\S]*?)<\/media:description>/;
const XML_ENTITY_PATTERN = /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi;

const NAMED_XML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/**
 * The newest video in a channel uploads feed, or null when the feed has no videos. Only
 * `<entry>` elements count: the feed's own `<published>` is the date the channel was created.
 */
export function findLatestUpload(feedXml: string): FeedUpload | null {
  let latestUpload: FeedUpload | null = null;

  for (const [entryXml] of feedXml.matchAll(ENTRY_PATTERN)) {
    const upload = parseEntry(entryXml);

    if (upload && (latestUpload === null || upload.publishedAt > latestUpload.publishedAt)) {
      latestUpload = upload;
    }
  }

  return latestUpload;
}

/**
 * Every video in a channel uploads feed, newest first. The feed has no length or live state,
 * so those stay unknown; the description, thumbnail and view count come along for free.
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

function parseEntry(entryXml: string): FeedUpload | null {
  const videoId = VIDEO_ID_PATTERN.exec(entryXml)?.[1]?.trim();
  const publishedAt = Date.parse(PUBLISHED_PATTERN.exec(entryXml)?.[1]?.trim() ?? '');

  return videoId && !Number.isNaN(publishedAt) ? { videoId, publishedAt } : null;
}

function parseEntryVideo(entryXml: string): ChannelVideo | null {
  const upload = parseEntry(entryXml);

  if (!upload) {
    return null;
  }

  const viewCount = VIEW_COUNT_PATTERN.exec(entryXml)?.[1];
  const description = DESCRIPTION_PATTERN.exec(entryXml)?.[1];

  return {
    ...upload,
    title: decodeXmlEntities(TITLE_PATTERN.exec(entryXml)?.[1]?.trim() ?? ''),
    thumbnailUrl: THUMBNAIL_PATTERN.exec(entryXml)?.[1] ?? null,
    durationSeconds: null,
    viewCount: viewCount === undefined ? null : Number(viewCount),
    liveStatus: 'none',
    ...(description === undefined ? {} : { description: decodeXmlEntities(description) }),
  };
}

/** "Tom &amp; Jerry&#39;s" -> "Tom & Jerry's". */
export function decodeXmlEntities(text: string): string {
  return text.replace(XML_ENTITY_PATTERN, (entity, name: string) => {
    const lowerCaseName = name.toLowerCase();

    if (lowerCaseName.startsWith('#x')) {
      return String.fromCodePoint(Number.parseInt(lowerCaseName.slice(2), 16));
    }

    if (lowerCaseName.startsWith('#')) {
      return String.fromCodePoint(Number.parseInt(lowerCaseName.slice(1), 10));
    }

    return NAMED_XML_ENTITIES[lowerCaseName] ?? entity;
  });
}

/** Thrown when the feed can't be read, so the caller can ask the Data API instead. */
export class ChannelUploadsFeedError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ChannelUploadsFeedError';
  }
}

/**
 * The channel's newest upload according to its feed. A channel without uploads has no feed
 * (404), which counts as no upload.
 */
export async function fetchLatestUploadFromFeed(
  channelId: string,
  options?: FeedRequestOptions,
): Promise<FeedUpload | null> {
  const feedXml = await fetchChannelUploadsFeed(channelId, options);
  return feedXml === null ? null : findLatestUpload(feedXml);
}

/** The channel's 15 newest uploads, newest first; empty for a channel without uploads. */
export async function fetchVideosFromFeed(
  channelId: string,
  options?: FeedRequestOptions,
): Promise<ChannelVideo[]> {
  const feedXml = await fetchChannelUploadsFeed(channelId, options);
  return feedXml === null ? [] : parseFeedVideos(feedXml);
}

/** The feed's XML, or null when the channel has no feed because it never uploaded (404). */
async function fetchChannelUploadsFeed(
  channelId: string,
  { retryDelaysMs = FEED_RETRY_DELAYS_MS }: FeedRequestOptions = {},
): Promise<string | null> {
  let response: Response;

  try {
    response = await monitoredFetch(
      buildChannelUploadsFeedUrl(channelId),
      { headers: { Accept: 'application/atom+xml' } },
      { retryDelaysMs },
    );
  } catch (error) {
    throw new ChannelUploadsFeedError('Could not reach the uploads feed.', { cause: error });
  }

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new ChannelUploadsFeedError(`The uploads feed answered HTTP ${response.status}.`);
  }

  return response.text();
}
