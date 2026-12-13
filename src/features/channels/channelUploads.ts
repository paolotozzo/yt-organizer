import { useCallback, useReducer } from 'react';

import { useRemoteFlags } from '@/features/flags/RemoteFlagsProvider';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { fetchPlaylistVideosPage } from '@/features/videos/channelVideosApi';
import { useChannelVideos } from '@/features/videos/useChannelVideos';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { useUploadsWithFeed } from '@/features/videos/useUploadsWithFeed';
import { youtubeCacheEntryNames } from '@/features/youtube/freshnessPolicy';
import { getLongVideosPlaylistId, getShortsPlaylistId } from '@/features/youtube/uploadsPlaylist';
import { isQuotaError, YoutubeApiError } from '@/features/youtube/youtubeApiClient';

import type { ChannelUploadsTabKey } from './channelTabs';

/**
 * Channels whose long-video playlist failed in this session: their tabs split all uploads on
 * the device instead, without asking for the playlists again until the next launch.
 */
const channelsWithoutSplitPlaylists = new Set<string>();

export type ChannelUploads = {
  channelId: string;
  getAccessToken: () => Promise<string>;
  /**
   * Whether the Videos and Shorts tabs each load their own upload playlist (long videos or
   * Shorts), rather than all uploads split on the device.
   */
  usesSplitPlaylists: boolean;
  /** All uploads, loaded only while the tabs split them on the device. */
  allUploads: PagedVideos<ChannelVideo>;
  /** Switches the tabs back to splitting all uploads, after a split playlist failed. */
  markSplitPlaylistsUnavailable: () => void;
};

/**
 * Where a channel page's Videos and Shorts tabs get their videos. With the remote flag
 * `useUploadSplitPlaylists` on, each tab loads YouTube's own playlist of that kind, so each
 * loads and saves only the videos it shows; if the playlists fail, the tabs go back to splitting
 * all uploads on the device, as they do with the flag off.
 */
export function useChannelUploads(
  channelId: string,
  getAccessToken: () => Promise<string>,
): ChannelUploads {
  const { useUploadSplitPlaylists } = useRemoteFlags();
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const usesSplitPlaylists =
    useUploadSplitPlaylists &&
    getLongVideosPlaylistId(channelId) !== null &&
    !channelsWithoutSplitPlaylists.has(channelId);
  const allUploads = useChannelVideos(channelId, getAccessToken, {
    isEnabled: !usesSplitPlaylists,
  });

  const markSplitPlaylistsUnavailable = useCallback(() => {
    if (!channelsWithoutSplitPlaylists.has(channelId)) {
      console.warn(`Upload playlists failed for ${channelId}; splitting all uploads instead`);
      channelsWithoutSplitPlaylists.add(channelId);
      rerender();
    }
  }, [channelId]);

  return {
    channelId,
    getAccessToken,
    usesSplitPlaylists,
    allUploads,
    markSplitPlaylistsUnavailable,
  };
}

/**
 * One tab's own upload playlist: the channel's long videos or its Shorts, with the free feed of
 * the same playlist for checks and as a fallback. An empty or refused long-video playlist means
 * the playlists can't be used for this channel, so the tabs switch back to splitting all uploads.
 * An empty Shorts playlist just means the channel has no Shorts.
 */
export function useSplitPlaylistTab(
  uploads: ChannelUploads,
  tabKey: ChannelUploadsTabKey,
): PagedVideos<ChannelVideo> {
  const { channelId, getAccessToken, usesSplitPlaylists, markSplitPlaylistsUnavailable } = uploads;
  const playlistId =
    (tabKey === 'videos' ? getLongVideosPlaylistId(channelId) : getShortsPlaylistId(channelId)) ??
    '';

  const fetchPage = useCallback(
    async (pageToken: string | null) => {
      try {
        const page = await fetchPlaylistVideosPage(await getAccessToken(), playlistId, pageToken);

        if (tabKey === 'videos' && pageToken === null && page.videos.length === 0) {
          markSplitPlaylistsUnavailable();
        }

        return page;
      } catch (error) {
        if (isRefusedPlaylistError(error)) {
          markSplitPlaylistsUnavailable();
        }

        throw error;
      }
    },
    [getAccessToken, markSplitPlaylistsUnavailable, playlistId, tabKey],
  );

  return useUploadsWithFeed({
    entryName: youtubeCacheEntryNames.channelUploadsPlaylist(playlistId),
    fetchPage,
    feedId: playlistId,
    isEnabled: usesSplitPlaylists && playlistId !== '',
  });
}

/**
 * YouTube refused the playlist itself, as it would if it stopped offering it. A used-up quota,
 * a rate limit, an expired sign-in or no connection say nothing about the playlist: the
 * all-uploads list would fail the same way.
 */
function isRefusedPlaylistError(error: unknown): boolean {
  if (!(error instanceof YoutubeApiError) || isQuotaError(error)) {
    return false;
  }

  const { httpStatus, reason } = error;
  const isRateLimit = reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded';
  return (httpStatus === 400 || httpStatus === 403) && !isRateLimit;
}
