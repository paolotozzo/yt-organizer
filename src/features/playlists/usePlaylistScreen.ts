import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import type { PlaylistVideo } from '@/features/videos/channelVideo';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { usePlaylistVideos } from '@/features/videos/usePlaylistVideos';
import { i18n } from '@/i18n/i18n';

type PlaylistScreenParams = {
  playlistId: string;
  title?: string;
  /** The channel whose page the playlist was opened from; absent for the user's own playlists. */
  channelId?: string;
};

type PlaylistScreenData = {
  title: string;
  /** The channel whose page the playlist was opened from, when subscribed to. */
  owningChannel: SubscribedChannel | undefined;
  videos: PagedVideos<PlaylistVideo>;
  /** Each video's uploader, which may be another channel than the playlist's. */
  getVideoChannel: (video: PlaylistVideo) => VideoChannel;
};

/** What a playlist screen shows, on the phone and the TV, from the route's parameters. */
export function usePlaylistScreen(): PlaylistScreenData {
  const { playlistId, title, channelId } = useLocalSearchParams<PlaylistScreenParams>();
  const { getAccessToken } = useAuth();
  const { subscribedChannels } = useChannelInbox();
  const videos = usePlaylistVideos(playlistId, getAccessToken);
  const owningChannel = subscribedChannels.find(
    (candidate) => candidate.channelId === channelId,
  );

  const getVideoChannel = useCallback(
    (video: PlaylistVideo): VideoChannel => {
      const subscribedUploader = subscribedChannels.find(
        (candidate) => candidate.channelId === video.channelId,
      );

      return {
        channelId: video.channelId,
        title: video.channelTitle || subscribedUploader?.title || i18n.t('common.unknownChannel'),
        thumbnailUrl: subscribedUploader?.thumbnailUrl ?? null,
      };
    },
    [subscribedChannels],
  );

  return { title: title ?? 'Playlist', owningChannel, videos, getVideoChannel };
}
