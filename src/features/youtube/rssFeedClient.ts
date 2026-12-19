import { monitoredFetch } from '@/features/network/monitoredFetch';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { DEFAULT_REQUEST_TIMEOUT_MS } from '@/utils/resilientFetch';

import { isUploadsFeed, parseFeedVideos } from './channelUploadsFeed';
import { buildFeedRequestUrl } from './feedRequestUrl';
import { pickSimulatedTrouble } from './simulatedFeedTrouble';

/** How YouTube answered one request for a channel's free uploads feed. */
export type FeedAnswer =
  | { kind: 'feed'; videos: ChannelVideo[] }
  /** 404. YouTube also answers it for channels that exist, at times for minutes on end. */
  | { kind: 'missing' }
  /** 429 or 5xx, with the pause YouTube asked for, if it did. */
  | { kind: 'busy'; retryAfterMilliseconds: number | null }
  /** Any other answer that isn't a feed, such as an HTML page. */
  | { kind: 'invalid' }
  | { kind: 'unreachable' };

const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;

/**
 * Asks once for a channel's free uploads feed, or an upload playlist's when given a "UU…" id. Never throws and never retries: the feed store
 * decides what each answer means and when to ask again. This is the only place that requests
 * feeds; go through the feed store, which limits how many are requested at once.
 */
export async function requestChannelFeed(channelId: string): Promise<FeedAnswer> {
  const simulatedTrouble = pickSimulatedTrouble();

  if (simulatedTrouble) {
    return simulatedTrouble;
  }

  try {
    const response = await monitoredFetch(
      buildFeedRequestUrl(channelId),
      {},
      { retry: false },
    );
    return response.ok ? readFeed(await readBodyInTime(response)) : classifyFailure(response);
  } catch {
    return { kind: 'unreachable' };
  }
}

function readFeed(body: string): FeedAnswer {
  return isUploadsFeed(body)
    ? { kind: 'feed', videos: parseFeedVideos(body) }
    : { kind: 'invalid' };
}

function classifyFailure(response: Response): FeedAnswer {
  if (response.status === HTTP_NOT_FOUND) {
    return { kind: 'missing' };
  }

  if (response.status === HTTP_TOO_MANY_REQUESTS || response.status >= 500) {
    return {
      kind: 'busy',
      retryAfterMilliseconds: parseRetryAfter(response.headers.get('retry-after'), Date.now()),
    };
  }

  return { kind: 'invalid' };
}

/** The header holds either seconds or a date; null when it is absent or unreadable. */
export function parseRetryAfter(headerValue: string | null, now: number): number | null {
  if (!headerValue) {
    return null;
  }

  const seconds = Number(headerValue);
  const delayMilliseconds = Number.isNaN(seconds) ? Date.parse(headerValue) - now : seconds * 1000;
  return delayMilliseconds > 0 ? delayMilliseconds : null;
}

/** The request's own timeout ends with the headers, and a stalled body must not hang forever. */
function readBodyInTime(response: Response): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The feed took too long to arrive')),
      DEFAULT_REQUEST_TIMEOUT_MS,
    );
    response
      .text()
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}
