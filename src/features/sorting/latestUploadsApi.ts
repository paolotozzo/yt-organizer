import { fetchLatestUploadFromFeed } from '@/features/youtube/channelUploadsFeed';
import {
  fetchYoutubeResource,
  isQuotaError,
  YoutubeApiError,
} from '@/features/youtube/youtubeApiClient';
import { getUploadsPlaylistId } from '@/features/youtube/uploadsPlaylist';
import { mapWithConcurrency } from '@/utils/mapWithConcurrency';

import type { LatestUploadCache } from './latestUploadCache';

/**
 * Parallel requests while checking many channels. Kept low so a run doesn't hit YouTube's
 * feeds in bursts, since they answer 503 when busy.
 */
const CONCURRENT_REQUEST_LIMIT = 4;

type PlaylistItemListResponse = {
  items?: { contentDetails?: { videoPublishedAt?: string } }[];
};

/**
 * Share of the channels in one run whose feed may fail and still be asked from the Data API.
 * When feeds fail more than this, YouTube's feeds are likely down or blocking the app, and
 * falling back for every channel would spend a quota unit each (200 for 200 channels, every hour).
 */
const MAX_FEED_FALLBACK_SHARE = 0.2;
/** Small runs still get a few fallbacks, so one or two odd channels don't stop them. */
const MIN_FEED_FALLBACKS = 3;

/** Thrown when too many feeds failed in a run to keep asking the Data API instead. */
export class UploadFeedsUnavailableError extends Error {
  constructor() {
    super(
      "Latest upload sort is incomplete: YouTube's upload feeds are busy. Trying again soon.",
    );
    this.name = 'UploadFeedsUnavailableError';
  }
}

/**
 * Circuit breaker for the feed-to-API fallback in one run: allows a fallback for up to ~20% of
 * the run's channels, then opens and refuses every further one.
 */
export class FeedFallbackBreaker {
  private readonly maxFallbacks: number;
  private fallbackCount = 0;

  constructor(channelCount: number) {
    this.maxFallbacks = Math.max(
      MIN_FEED_FALLBACKS,
      Math.floor(channelCount * MAX_FEED_FALLBACK_SHARE),
    );
  }

  get isOpen(): boolean {
    return this.fallbackCount >= this.maxFallbacks;
  }

  /** Records a failed feed. Returns whether the Data API may still be asked for that channel. */
  tryFallback(): boolean {
    if (this.isOpen) {
      return false;
    }

    this.fallbackCount += 1;
    return true;
  }
}

export type LatestUploadSources = {
  fetchFromFeed: (channelId: string) => Promise<number | null>;
  fetchFromApi: (accessToken: string, channelId: string) => Promise<number | null>;
};

const defaultLatestUploadSources: LatestUploadSources = {
  fetchFromFeed: async (channelId) =>
    (await fetchLatestUploadFromFeed(channelId))?.publishedAt ?? null,
  fetchFromApi: (accessToken, channelId) => fetchLatestUploadTimeFromApi(accessToken, channelId),
};

/**
 * Publish time of the channel's newest upload, or null when it has none. Reads the free
 * uploads feed first and only spends a quota unit on the Data API when the feed fails and
 * `breaker` still allows it.
 */
async function fetchLatestUploadTime(
  accessToken: string,
  channelId: string,
  breaker: FeedFallbackBreaker,
  sources: LatestUploadSources,
): Promise<number | null> {
  try {
    return await sources.fetchFromFeed(channelId);
  } catch (feedError) {
    if (!breaker.tryFallback()) {
      throw new UploadFeedsUnavailableError();
    }

    console.warn(`Uploads feed failed for channel ${channelId}, asking the API`, feedError);
    return sources.fetchFromApi(accessToken, channelId);
  }
}

/** The same answer from the uploads playlist, at 1 quota unit per channel. */
async function fetchLatestUploadTimeFromApi(
  accessToken: string,
  channelId: string,
): Promise<number | null> {
  const uploadsPlaylistId = getUploadsPlaylistId(channelId);

  if (!uploadsPlaylistId) {
    return null;
  }

  try {
    const response = await fetchYoutubeResource<PlaylistItemListResponse>(
      accessToken,
      'playlistItems',
      { part: 'contentDetails', playlistId: uploadsPlaylistId, maxResults: '1' },
    );
    const publishedAt = response.items?.[0]?.contentDetails?.videoPublishedAt;
    const publishedTime = publishedAt ? Date.parse(publishedAt) : Number.NaN;

    return Number.isNaN(publishedTime) ? null : publishedTime;
  } catch (error) {
    // Channels without any public upload have no uploads playlist.
    if (error instanceof YoutubeApiError && error.httpStatus === 404) {
      return null;
    }

    throw error;
  }
}

export type LatestUploadsFeedCheckResult = {
  freshChecks: LatestUploadCache;
  /** Channels whose feed failed; they keep their previous check. */
  failedChannelIds: string[];
};

/**
 * Checks the latest upload of every given channel from the free feeds only, one try each, so
 * checks that run on their own never spend quota. Failed channels are for a later check.
 */
export async function checkLatestUploadsFromFeeds(
  channelIds: readonly string[],
  onProgress: (checkedCount: number) => void,
  fetchFromFeed: LatestUploadSources['fetchFromFeed'] = fetchLatestUploadTimeOnce,
): Promise<LatestUploadsFeedCheckResult> {
  const freshChecks: LatestUploadCache = {};
  const failedChannelIds: string[] = [];

  await mapWithConcurrency(
    channelIds,
    CONCURRENT_REQUEST_LIMIT,
    async (channelId) => {
      try {
        const latestUploadAt = await fetchFromFeed(channelId);
        freshChecks[channelId] = { checkedAt: Date.now(), latestUploadAt };
      } catch (error) {
        failedChannelIds.push(channelId);
        console.warn(`Could not check the latest upload of channel ${channelId}`, error);
      }
    },
    onProgress,
  );

  return { freshChecks, failedChannelIds };
}

async function fetchLatestUploadTimeOnce(channelId: string): Promise<number | null> {
  return (await fetchLatestUploadFromFeed(channelId, { retryDelaysMs: [] }))?.publishedAt ?? null;
}

export type LatestUploadsCheckResult = {
  freshChecks: LatestUploadCache;
  /**
   * Set when a quota or session error, or too many failing feeds, stopped the run early. The
   * checks so far are kept. Its message can be shown as is.
   */
  stoppedBecause: YoutubeApiError | UploadFeedsUnavailableError | null;
};

/**
 * Checks the latest upload of every given channel. A failure on one channel only skips that
 * channel, except quota and session errors and an open feed breaker, which stop the whole run.
 */
export async function checkLatestUploads(
  accessToken: string,
  channelIds: readonly string[],
  onProgress: (checkedCount: number) => void,
  sources: LatestUploadSources = defaultLatestUploadSources,
): Promise<LatestUploadsCheckResult> {
  const freshChecks: LatestUploadCache = {};
  const breaker = new FeedFallbackBreaker(channelIds.length);
  let stoppingError: LatestUploadsCheckResult['stoppedBecause'] = null;

  await mapWithConcurrency(
    channelIds,
    CONCURRENT_REQUEST_LIMIT,
    async (channelId) => {
      if (stoppingError) {
        return;
      }

      try {
        const latestUploadAt = await fetchLatestUploadTime(accessToken, channelId, breaker, sources);
        freshChecks[channelId] = { checkedAt: Date.now(), latestUploadAt };
      } catch (error) {
        if (isStoppingError(error)) {
          stoppingError ??= error;
        } else {
          console.warn(`Could not check the latest upload of channel ${channelId}`, error);
        }
      }
    },
    onProgress,
  );

  return { freshChecks, stoppedBecause: stoppingError };
}

function isStoppingError(error: unknown): error is YoutubeApiError | UploadFeedsUnavailableError {
  return (
    error instanceof UploadFeedsUnavailableError ||
    isQuotaError(error) ||
    (error instanceof YoutubeApiError && error.httpStatus === 401)
  );
}
