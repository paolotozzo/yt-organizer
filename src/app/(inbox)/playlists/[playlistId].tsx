import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { useAuth } from '@/features/auth/AuthProvider';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { PlaylistVideo } from '@/features/videos/channelVideo';
import { PagedVideoList } from '@/features/videos/components/PagedVideoList';
import { usePlaylistVideos } from '@/features/videos/usePlaylistVideos';
import { colors } from '@/theme/colors';

type PlaylistScreenParams = {
  playlistId: string;
  title?: string;
  /** The channel whose page the playlist was opened from. */
  channelId?: string;
};

/** A channel's playlist, in its own order. Its videos may come from other channels. */
export default function PlaylistScreen() {
  const { playlistId, title, channelId } = useLocalSearchParams<PlaylistScreenParams>();
  const { session, getAccessToken } = useAuth();
  const { subscribedChannels } = useChannelInbox();
  const videos = usePlaylistVideos(session?.user.id ?? '', playlistId, getAccessToken);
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
        title: video.channelTitle || subscribedUploader?.title || 'Unknown channel',
        thumbnailUrl: subscribedUploader?.thumbnailUrl ?? null,
      };
    },
    [subscribedChannels],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar title={title ?? 'Playlist'} subtitle={owningChannel?.title} />
      <PagedVideoList
        pagedVideos={videos}
        getVideoChannel={getVideoChannel}
        emptyMessage="This playlist has no public videos."
      />
      <NavigationBarScrim />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
