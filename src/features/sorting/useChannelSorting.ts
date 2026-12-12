import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { fetchAllSubscribedChannels } from '@/features/subscriptions/youtubeSubscriptionsApi';
import { reportSaveFailure } from '@/features/userData/saveFailureNotice';
import { YoutubeApiError } from '@/features/youtube/youtubeApiClient';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';
import {
  loadThroughCache,
  readCachedEntry,
  writeCachedEntry,
} from '@/features/youtube/youtubeDataCache';

import {
  buildRankByChannelId,
  sortChannels,
  type ChannelSortData,
  type ChannelSortOrder,
  type RankedSortOrder,
} from './channelSorting';
import {
  findChannelsNeedingCheck,
  isLatestUploadCache,
  updateLatestUploadCache,
  type LatestUploadCache,
} from './latestUploadCache';
import {
  checkLatestUploads,
  checkLatestUploadsFromFeeds,
  UploadFeedsUnavailableError,
  type LatestUploadsCheckResult,
} from './latestUploadsApi';
import { loadSortOrder, saveSortOrder } from './sortingStorage';

const DEFAULT_SORT_ORDER: ChannelSortOrder = 'relevance';

/** Pauses before each new check of the channels whose feed failed; the last one repeats. */
const INCOMPLETE_CHECK_RETRY_DELAYS_MILLISECONDS: readonly number[] = [
  60_000, 180_000, 600_000, 1_800_000,
];

/** Coming back to a channel list rechecks the sort data at most this often. */
const MINIMUM_RECHECK_INTERVAL_MILLISECONDS = 60_000;

export type SortProgress =
  | { status: 'idle' }
  | { status: 'loadingRanking' }
  | { status: 'checkingUploads'; checkedCount: number; totalCount: number };

export type ChannelSorting = {
  sortOrder: ChannelSortOrder;
  setSortOrder: (sortOrder: ChannelSortOrder) => void;
  /** The subscribed channels in the chosen order. */
  sortedChannels: SubscribedChannel[];
  latestUploadAtByChannelId: ReadonlyMap<string, number | null>;
  progress: SortProgress;
  /** Why the last ranking or upload check failed, if it did. */
  errorMessage: string | null;
  /**
   * Reloads YouTube's rankings and re-checks recent uploads. With `discardCachedData`, also
   * forgets every latest upload already checked (after the cache was cleared).
   */
  refreshSortData: (options?: { discardCachedData?: boolean }) => void;
  /**
   * Reloads what the current order needs if it is past its maximum age, or if its last load
   * failed. Latest uploads are then checked through the free feeds only.
   */
  recheckStaleSortData: () => void;
};

type RankByChannelIdByOrder = ChannelSortData['rankByChannelIdByOrder'];

/**
 * Sorts the subscriptions in the order the user picked, and loads the data that order needs
 * only when it is picked: YouTube's ranking for "relevance" and "unread", and each channel's
 * newest upload (cached on the device) for "latest upload".
 */
export function useChannelSorting(
  userId: string,
  getAccessToken: () => Promise<string>,
  subscribedChannels: SubscribedChannel[],
): ChannelSorting {
  const [sortOrder, setSortOrderState] = useState<ChannelSortOrder>(DEFAULT_SORT_ORDER);
  const [rankByChannelIdByOrder, setRankByChannelIdByOrder] = useState<RankByChannelIdByOrder>({});
  const [latestUploadCache, setLatestUploadCache] = useState<LatestUploadCache | null>(null);
  const [progress, setProgress] = useState<SortProgress>({ status: 'idle' });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latestUploadMaxAge, setLatestUploadMaxAge] = useState<number>(
    youtubeCacheMaxAge.latestUploads,
  );
  /** After a failure nothing is loaded until a retry, a recheck, a refresh or another order. */
  const [isPausedAfterFailure, setIsPausedAfterFailure] = useState(false);
  const [recheckCount, setRecheckCount] = useState(0);
  const isLoadingSortDataRef = useRef(false);
  /**
   * Whether the next upload check may ask the Data API for channels whose feed fails. Only the
   * first check and those the person asks for may; the ones that run on their own cost nothing.
   */
  const mayCheckSpendQuotaRef = useRef(true);
  /** Loaded rankings whose age is to be compared again, because the person came back. */
  const rankingsToRecheckRef = useRef(new Set<RankedSortOrder>());
  const lastRecheckAtRef = useRef(0);
  /** Rankings to fetch from YouTube even if cached, set by a pull to refresh. */
  const rankingsToRefetchRef = useRef(new Set<RankedSortOrder>());

  useStoredSortPreferences(userId, setSortOrderState, setLatestUploadCache);

  const resumeWithFreeChecks = useCallback(() => {
    mayCheckSpendQuotaRef.current = false;
    setIsPausedAfterFailure(false);
    setRecheckCount((count) => count + 1);
  }, []);
  const { scheduleRetry, cancelRetry } = useIncompleteCheckRetry(resumeWithFreeChecks);

  const setSortOrder = useCallback(
    (nextSortOrder: ChannelSortOrder) => {
      cancelRetry();
      mayCheckSpendQuotaRef.current = true;
      setSortOrderState(nextSortOrder);
      setErrorMessage(null);
      setIsPausedAfterFailure(false);
      saveSortOrder(userId, nextSortOrder).catch((error: unknown) =>
        reportSaveFailure('sort order', error),
      );
    },
    [cancelRetry, userId],
  );

  useEffect(() => {
    // The stored cache arrives together with the stored sort order, so this also waits for
    // the user's saved choice instead of loading data for the default one.
    const arePreferencesRestored = latestUploadCache !== null;

    if (
      !arePreferencesRestored ||
      subscribedChannels.length === 0 ||
      isLoadingSortDataRef.current ||
      isPausedAfterFailure
    ) {
      return;
    }

    const loadSortData = async () => {
      isLoadingSortDataRef.current = true;

      try {
        const needsRanking =
          isRankedSortOrder(sortOrder) &&
          (!rankByChannelIdByOrder[sortOrder] || rankingsToRecheckRef.current.delete(sortOrder));

        if (needsRanking) {
          setProgress({ status: 'loadingRanking' });
          const forceRefresh = rankingsToRefetchRef.current.delete(sortOrder);
          const rankByChannelId = await loadRanking(userId, getAccessToken, sortOrder, forceRefresh);
          setRankByChannelIdByOrder((current) => ({ ...current, [sortOrder]: rankByChannelId }));
          setErrorMessage(null);
        }

        if (sortOrder === 'latestUpload') {
          const channelIdsToCheck = findChannelsNeedingCheck(
            latestUploadCache,
            subscribedChannels.map((channel) => channel.channelId),
            Date.now(),
            latestUploadMaxAge,
          );

          if (channelIdsToCheck.length > 0) {
            const maySpendQuota = mayCheckSpendQuotaRef.current;
            mayCheckSpendQuotaRef.current = false;
            const checkUploads = maySpendQuota
              ? (onProgress: CheckProgressListener) =>
                  checkUploadsWithApiFallback(
                    getAccessToken,
                    latestUploadCache,
                    channelIdsToCheck,
                    onProgress,
                  )
              : (onProgress: CheckProgressListener) =>
                  checkUploadsForFree(channelIdsToCheck, onProgress);
            const { checks, stoppedBecause } = await refreshLatestUploads(
              checkUploads,
              channelIdsToCheck.length,
              setProgress,
            );
            const updatedCache = updateLatestUploadCache(
              latestUploadCache,
              checks,
              new Set(subscribedChannels.map((channel) => channel.channelId)),
            );
            setLatestUploadCache(updatedCache);
            writeCachedEntry(userId, youtubeCacheEntryNames.latestUploads, updatedCache);
            setErrorMessage(stoppedBecause?.message ?? null);
            setIsPausedAfterFailure(stoppedBecause !== null);

            if (stoppedBecause instanceof UploadFeedsUnavailableError) {
              scheduleRetry();
            } else {
              cancelRetry();
            }
          }

          setLatestUploadMaxAge(youtubeCacheMaxAge.latestUploads);
        }
      } catch (error) {
        setErrorMessage(describeError(error));
        setIsPausedAfterFailure(true);
        console.warn('Could not load the data to sort channels', error);
      } finally {
        isLoadingSortDataRef.current = false;
        setProgress({ status: 'idle' });
      }
    };

    loadSortData();
  }, [
    progress.status,
    cancelRetry,
    getAccessToken,
    isPausedAfterFailure,
    latestUploadCache,
    latestUploadMaxAge,
    rankByChannelIdByOrder,
    recheckCount,
    scheduleRetry,
    sortOrder,
    subscribedChannels,
    userId,
  ]);

  const refreshSortData = useCallback((options?: { discardCachedData?: boolean }) => {
    cancelRetry();
    mayCheckSpendQuotaRef.current = true;
    rankingsToRefetchRef.current = new Set(['relevance', 'unread']);
    setRankByChannelIdByOrder({});
    setErrorMessage(null);
    setIsPausedAfterFailure(false);

    if (options?.discardCachedData) {
      setLatestUploadCache({});
      setLatestUploadMaxAge(youtubeCacheMaxAge.latestUploads);
    } else {
      setLatestUploadMaxAge(youtubeCacheMaxAge.latestUploadsOnRefresh);
    }
  }, [cancelRetry]);

  const recheckStaleSortData = useCallback(() => {
    const now = Date.now();

    if (now - lastRecheckAtRef.current < MINIMUM_RECHECK_INTERVAL_MILLISECONDS) {
      return;
    }

    lastRecheckAtRef.current = now;
    rankingsToRecheckRef.current = new Set(['relevance', 'unread']);
    resumeWithFreeChecks();
  }, [resumeWithFreeChecks]);

  const latestUploadAtByChannelId = useMemo(
    () =>
      new Map(
        Object.entries(latestUploadCache ?? {}).map(([channelId, check]) => [
          channelId,
          check.latestUploadAt,
        ]),
      ),
    [latestUploadCache],
  );

  const sortedChannels = useMemo(
    () =>
      sortChannels(subscribedChannels, sortOrder, {
        rankByChannelIdByOrder,
        latestUploadAtByChannelId,
      }),
    [subscribedChannels, sortOrder, rankByChannelIdByOrder, latestUploadAtByChannelId],
  );

  return useMemo(
    () => ({
      sortOrder,
      setSortOrder,
      sortedChannels,
      latestUploadAtByChannelId,
      progress,
      errorMessage,
      refreshSortData,
      recheckStaleSortData,
    }),
    [
      sortOrder,
      setSortOrder,
      sortedChannels,
      latestUploadAtByChannelId,
      progress,
      errorMessage,
      refreshSortData,
      recheckStaleSortData,
    ],
  );
}

function useStoredSortPreferences(
  userId: string,
  onSortOrderLoaded: (sortOrder: ChannelSortOrder) => void,
  onLatestUploadCacheLoaded: (cache: LatestUploadCache) => void,
) {
  useEffect(() => {
    let isMounted = true;

    async function restorePreferences() {
      const [storedSortOrder, storedCache] = await Promise.all([
        loadSortOrder(userId).catch(() => null),
        readCachedEntry(userId, youtubeCacheEntryNames.latestUploads, isLatestUploadCache).then(
          (entry) => entry?.value ?? {},
        ),
      ]);

      if (isMounted) {
        if (storedSortOrder) {
          onSortOrderLoaded(storedSortOrder);
        }

        onLatestUploadCacheLoaded(storedCache);
      }
    }

    restorePreferences();

    return () => {
      isMounted = false;
    };
  }, [userId, onSortOrderLoaded, onLatestUploadCacheLoaded]);
}

function isRankedSortOrder(sortOrder: ChannelSortOrder): sortOrder is RankedSortOrder {
  return sortOrder === 'relevance' || sortOrder === 'unread';
}

/** YouTube's order for `sortOrder`, cached as the list of channel ids in that order. */
async function loadRanking(
  userId: string,
  getAccessToken: () => Promise<string>,
  sortOrder: RankedSortOrder,
  forceRefresh: boolean,
): Promise<Map<string, number>> {
  const channelIdsInApiOrder = await loadThroughCache({
    userId,
    entryName: youtubeCacheEntryNames.subscriptionRanking(sortOrder),
    maxAgeMilliseconds: youtubeCacheMaxAge.subscriptionRankings,
    forceRefresh,
    isValidValue: isStringList,
    fetchFreshValue: async () => {
      const accessToken = await getAccessToken();
      const channelsInApiOrder = await fetchAllSubscribedChannels(accessToken, sortOrder);
      return channelsInApiOrder.map((channel) => channel.channelId);
    },
  });

  return buildRankByChannelId(channelIdsInApiOrder);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

type CheckProgressListener = (checkedCount: number) => void;

type UploadChecks = {
  checks: LatestUploadCache;
  stoppedBecause: LatestUploadsCheckResult['stoppedBecause'];
};

async function refreshLatestUploads(
  checkUploads: (onProgress: CheckProgressListener) => Promise<UploadChecks>,
  totalCount: number,
  onProgress: (progress: SortProgress) => void,
): Promise<UploadChecks> {
  onProgress({ status: 'checkingUploads', checkedCount: 0, totalCount });
  return checkUploads((checkedCount) =>
    onProgress({ status: 'checkingUploads', checkedCount, totalCount }),
  );
}

/** The thorough check: a few channels whose feed fails are asked from the Data API. */
async function checkUploadsWithApiFallback(
  getAccessToken: () => Promise<string>,
  currentCache: LatestUploadCache,
  channelIdsToCheck: string[],
  onProgress: CheckProgressListener,
): Promise<UploadChecks> {
  const { freshChecks, stoppedBecause } = await checkLatestUploads(
    await getAccessToken(),
    channelIdsToCheck,
    onProgress,
  );
  const checks = stoppedBecause
    ? freshChecks
    : { ...markAsChecked(currentCache, channelIdsToCheck), ...freshChecks };

  return { checks, stoppedBecause };
}

/** The check that runs on its own, from the free feeds; it is incomplete while any feed fails. */
async function checkUploadsForFree(
  channelIdsToCheck: string[],
  onProgress: CheckProgressListener,
): Promise<UploadChecks> {
  const { freshChecks, failedChannelIds } = await checkLatestUploadsFromFeeds(
    channelIdsToCheck,
    onProgress,
  );

  return {
    checks: freshChecks,
    stoppedBecause: failedChannelIds.length > 0 ? new UploadFeedsUnavailableError() : null,
  };
}

/** Runs `onRetry` some time after each incomplete check, ever later while they keep failing. */
function useIncompleteCheckRetry(onRetry: () => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleRetry = useCallback(() => {
    clearTimer();
    const delayIndex = Math.min(
      retryCountRef.current,
      INCOMPLETE_CHECK_RETRY_DELAYS_MILLISECONDS.length - 1,
    );
    retryCountRef.current += 1;
    timerRef.current = setTimeout(onRetry, INCOMPLETE_CHECK_RETRY_DELAYS_MILLISECONDS[delayIndex]);
  }, [clearTimer, onRetry]);

  const cancelRetry = useCallback(() => {
    clearTimer();
    retryCountRef.current = 0;
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  return { scheduleRetry, cancelRetry };
}

/**
 * Channels whose check failed keep their previous value but count as checked, so they are
 * retried at the next expiry instead of in an endless loop.
 */
function markAsChecked(cache: LatestUploadCache, channelIds: string[]): LatestUploadCache {
  const checkedAt = Date.now();

  return Object.fromEntries(
    channelIds.map((channelId) => [
      channelId,
      { checkedAt, latestUploadAt: cache[channelId]?.latestUploadAt ?? null },
    ]),
  );
}

function describeError(error: unknown): string {
  if (error instanceof YoutubeApiError) {
    return error.message;
  }

  return 'Could not load the sort order from YouTube. Pull down to try again.';
}
