import { router } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvGrid } from '@/components/tv/TvGrid';
import { TvLoadingMessage } from '@/components/tv/TvLoadingMessage';
import { useAuth } from '@/features/auth/AuthProvider';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import type { ChannelPlaylist } from '@/features/playlists/channelPlaylist';
import { useChannelPlaylists } from '@/features/playlists/useChannelPlaylists';
import { TV_VIDEO_GRID_COLUMNS } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvPlaylistCard } from './TvPlaylistCard';

type TvChannelPlaylistGridProps = {
  channelId: string;
  /** Space beside the grid; less than the screen margin when it sits beside the side menu. */
  horizontalPadding?: number;
};

/** A channel's Playlists tab on Google TV: its playlists as a grid; selecting one opens it. */
export function TvChannelPlaylistGrid({
  channelId,
  horizontalPadding = tvSpacing.screenHorizontal,
}: TvChannelPlaylistGridProps) {
  const { getAccessToken } = useAuth();
  const playlists = useChannelPlaylists(channelId, getAccessToken);
  const { state } = playlists;

  const openPlaylist = useCallback(
    (playlist: ChannelPlaylist) =>
      router.push({
        pathname: '/playlists/[playlistId]',
        params: { playlistId: playlist.playlistId, title: playlist.title, channelId },
      }),
    [channelId],
  );

  if (state.status !== 'loaded') {
    return state.status === 'failed' ? (
      <StatusView status="failed" errorMessage={state.errorMessage} onRetry={playlists.refresh} />
    ) : (
      <TvLoadingMessage message="Loading playlists…" horizontalPadding={horizontalPadding} />
    );
  }

  return (
    <TvGrid
      items={state.value}
      columns={TV_VIDEO_GRID_COLUMNS}
      horizontalPadding={horizontalPadding}
      renderItem={(playlist, _, itemWidth) => (
        <TvPlaylistCard playlist={playlist} onPress={openPlaylist} width={itemWidth} />
      )}
      ListHeaderComponent={
        <RefreshProblemText
          problem={playlists.problem}
          listedThings="playlists"
          style={styles.problem}
        />
      }
      ListEmptyComponent={
        <Text style={styles.emptyMessage}>This channel has no public playlists.</Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  problem: {
    paddingHorizontal: 0,
    fontSize: tvFontSizes.body,
  },
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
