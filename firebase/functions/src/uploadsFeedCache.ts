/**
 * The web app's way to YouTube's public uploads feeds, which browsers can't read themselves
 * (YouTube sends no CORS headers). Served at /api/feed on the web app's site.
 *
 * It asks YouTube for one feed and answers with YouTube's own reply. A good feed is marked
 * cacheable, so Firebase Hosting's CDN keeps it and every web user shares one copy for a while:
 * YouTube sees one request per channel per cache period, however many people follow it. Failures
 * are passed on uncached, with YouTube's status and Retry-After, so the app's own retries and its
 * fallback to the YouTube API work as they do on phones.
 */

const YOUTUBE_FEED_URL = 'https://www.youtube.com/feeds/videos.xml';

/** A channel id ("UC…") or one of its upload playlists ("UU…", "UULF…", "UUSH…"). */
const FEED_ID_PATTERN = /^(UC[A-Za-z0-9_-]{22}|UU[A-Za-z0-9_-]{22,24})$/;

/** The same check the app makes: YouTube sometimes answers 200 with an HTML page. */
const FEED_PATTERN = /<feed[\s>]/;

const YOUTUBE_TIMEOUT_MS = 8_000;

/** Browsers keep a good feed 10 minutes; the CDN keeps it for 30. */
export const GOOD_FEED_CACHE_CONTROL = 'public, max-age=600, s-maxage=1800';
export const UNCACHED = 'no-store';

export type FeedReply = {
  status: number;
  body: string;
  contentType: string;
  cacheControl: string;
  retryAfter: string | null;
};

export function isValidFeedId(feedId: unknown): feedId is string {
  return typeof feedId === 'string' && FEED_ID_PATTERN.test(feedId);
}

export function buildYoutubeFeedUrl(feedId: string): string {
  const parameter = feedId.startsWith('UU') ? 'playlist_id' : 'channel_id';
  return `${YOUTUBE_FEED_URL}?${parameter}=${encodeURIComponent(feedId)}`;
}

/** Asks YouTube once for the feed. Never throws: an unreachable YouTube is a 502 reply. */
export async function fetchFeedReply(
  feedId: string,
  fetchFeed: typeof fetch = fetch,
): Promise<FeedReply> {
  try {
    const response = await fetchFeed(buildYoutubeFeedUrl(feedId), {
      signal: AbortSignal.timeout(YOUTUBE_TIMEOUT_MS),
    });
    const body = await response.text();
    const isGoodFeed = response.ok && FEED_PATTERN.test(body);

    return {
      status: response.status,
      body,
      contentType: response.headers.get('content-type') ?? 'text/xml; charset=UTF-8',
      cacheControl: isGoodFeed ? GOOD_FEED_CACHE_CONTROL : UNCACHED,
      retryAfter: response.headers.get('retry-after'),
    };
  } catch {
    return {
      status: 502,
      body: 'YouTube could not be reached',
      contentType: 'text/plain; charset=UTF-8',
      cacheControl: UNCACHED,
      retryAfter: null,
    };
  }
}
