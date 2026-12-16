import { fetchYoutubeResource, YoutubeApiError } from '@/features/youtube/youtubeApiClient';
import { parseYoutubeCount } from '@/features/youtube/youtubeCount';

import type { ChannelProfile } from './channelProfile';
import { i18n } from '@/i18n/i18n';

type YoutubeThumbnails = {
  default?: { url?: string };
  medium?: { url?: string };
  high?: { url?: string };
};

type ChannelResource = {
  id?: string;
  snippet?: {
    title?: string;
    description?: string;
    customUrl?: string;
    thumbnails?: YoutubeThumbnails;
  };
  statistics?: {
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
    videoCount?: string;
  };
  brandingSettings?: { image?: { bannerExternalUrl?: string } };
};

type ChannelListResponse = { items?: ChannelResource[] };

/** The channel's header details. channels.list costs 1 quota unit whatever parts are asked. */
export async function fetchChannelProfile(
  accessToken: string,
  channelId: string,
): Promise<ChannelProfile> {
  const response = await fetchYoutubeResource<ChannelListResponse>(accessToken, 'channels', {
    part: 'snippet,statistics,brandingSettings',
    id: channelId,
  });
  const resource = response.items?.[0];

  if (!resource?.id || !resource.snippet) {
    throw new YoutubeApiError(i18n.t('channels.unavailable'));
  }

  return toChannelProfile(resource.id, resource);
}

function toChannelProfile(channelId: string, resource: ChannelResource): ChannelProfile {
  const { snippet, statistics, brandingSettings } = resource;
  const isSubscriberCountHidden = statistics?.hiddenSubscriberCount === true;

  return {
    channelId,
    title: snippet?.title || i18n.t('common.untitledChannel'),
    handle: toHandle(snippet?.customUrl),
    description: snippet?.description?.trim() ?? '',
    avatarUrl:
      snippet?.thumbnails?.high?.url ??
      snippet?.thumbnails?.medium?.url ??
      snippet?.thumbnails?.default?.url ??
      null,
    bannerUrl: brandingSettings?.image?.bannerExternalUrl ?? null,
    subscriberCount: isSubscriberCountHidden ? null : parseYoutubeCount(statistics?.subscriberCount),
    videoCount: parseYoutubeCount(statistics?.videoCount),
  };
}

/** customUrl is the handle for most channels; old custom URLs come without the "@". */
function toHandle(customUrl: string | undefined): string | null {
  if (!customUrl) {
    return null;
  }

  return customUrl.startsWith('@') ? customUrl : `@${customUrl}`;
}
