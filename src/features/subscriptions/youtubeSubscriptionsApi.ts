import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import type { SubscribedChannel } from './subscribedChannel';
import { i18n } from '@/i18n/i18n';

/** The orders subscriptions.list can return. "relevance" is YouTube's engagement ranking. */
export type SubscriptionListOrder = 'alphabetical' | 'relevance' | 'unread';

/** The largest page size subscriptions.list allows. */
const MAX_RESULTS_PER_PAGE = 50;

/** Stops a misbehaving API from paginating forever (200 pages = 10,000 subscriptions). */
const MAX_PAGE_COUNT = 200;

type YoutubeThumbnail = { url?: string };

type YoutubeSubscriptionResource = {
  snippet?: {
    title?: string;
    description?: string;
    resourceId?: { channelId?: string };
    thumbnails?: { default?: YoutubeThumbnail; medium?: YoutubeThumbnail; high?: YoutubeThumbnail };
  };
  contentDetails?: { newItemCount?: number };
};

type YoutubeSubscriptionListResponse = {
  items?: YoutubeSubscriptionResource[];
  nextPageToken?: string;
  pageInfo?: { totalResults?: number };
};

/**
 * Fetches the full set of channels the user subscribes to, for deciding which channels the
 * user follows. YouTube's alphabetical listing is unreliable: on 2026-12-06 it returned 433,
 * 494 and 468 of one account's 572 channels on three fetches, missing different ones each
 * time, while the relevance listing returned all 572. So this reads the relevance listing and,
 * only if it still comes back short of YouTube's own total, adds what an alphabetical pass finds.
 * The channels stay in relevance order, which the app offers as a sort order; any that only the
 * alphabetical pass finds come last.
 */
export async function fetchSubscribedChannelSet(accessToken: string): Promise<SubscribedChannel[]> {
  const relevance = await fetchSubscriptionPages(accessToken, 'relevance');

  if (relevance.totalResults === undefined || relevance.channels.length >= relevance.totalResults) {
    return relevance.channels;
  }

  const alphabetical = await fetchSubscriptionPages(accessToken, 'alphabetical');
  const channelIds = new Set(relevance.channels.map((channel) => channel.channelId));

  return [
    ...relevance.channels,
    ...alphabetical.channels.filter((channel) => !channelIds.has(channel.channelId)),
  ];
}

/**
 * Fetches every channel the signed-in user subscribes to (subscriptions.list with
 * `mine=true`), following page tokens until the last page. Channels come back in the
 * requested `order`. Costs one quota unit per 50 channels.
 */
export async function fetchAllSubscribedChannels(
  accessToken: string,
  order: SubscriptionListOrder,
): Promise<SubscribedChannel[]> {
  return (await fetchSubscriptionPages(accessToken, order)).channels;
}

async function fetchSubscriptionPages(
  accessToken: string,
  order: SubscriptionListOrder,
): Promise<{ channels: SubscribedChannel[]; totalResults: number | undefined }> {
  const channelsById = new Map<string, SubscribedChannel>();
  let pageToken: string | undefined;
  let pageCount = 0;
  let totalResults: number | undefined;

  do {
    const page = await fetchYoutubeResource<YoutubeSubscriptionListResponse>(
      accessToken,
      'subscriptions',
      buildPageQuery(order, pageToken),
    );

    for (const subscription of page.items ?? []) {
      const channel = toSubscribedChannel(subscription);

      if (channel && !channelsById.has(channel.channelId)) {
        channelsById.set(channel.channelId, channel);
      }
    }

    totalResults ??= page.pageInfo?.totalResults;
    pageToken = page.nextPageToken;
    pageCount += 1;
  } while (pageToken && pageCount < MAX_PAGE_COUNT);

  return { channels: [...channelsById.values()], totalResults };
}

function buildPageQuery(
  order: SubscriptionListOrder,
  pageToken: string | undefined,
): Record<string, string> {
  return {
    part: 'snippet,contentDetails',
    mine: 'true',
    order,
    maxResults: String(MAX_RESULTS_PER_PAGE),
    ...(pageToken ? { pageToken } : {}),
  };
}

function toSubscribedChannel(subscription: YoutubeSubscriptionResource): SubscribedChannel | null {
  const snippet = subscription.snippet;
  const channelId = snippet?.resourceId?.channelId;

  if (!snippet || !channelId) {
    return null;
  }

  const thumbnails = snippet.thumbnails;

  return {
    channelId,
    title: snippet.title ?? i18n.t('common.untitledChannel'),
    description: snippet.description ?? '',
    thumbnailUrl: thumbnails?.medium?.url ?? thumbnails?.default?.url ?? thumbnails?.high?.url ?? null,
    newItemCount: subscription.contentDetails?.newItemCount ?? 0,
  };
}
