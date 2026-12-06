import { router } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, StyleSheet, Text } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { useAuth } from '@/features/auth/AuthProvider';
import type { ChannelPlaylist } from '@/features/playlists/channelPlaylist';
import { useChannelPlaylists } from '@/features/playlists/useChannelPlaylists';
import { TV_VIDEO_GRID_COLUMNS } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvPlaylistCard } from './TvPlaylistCard';

/** A channel's Playlists tab on Google TV: its playlists as a grid; selecting one opens it. */
export function TvChannelPlaylistGrid({ channelId }: { channelId: string }) {
  const { session, getAccessToken } = useAuth();
  const playlists = useChannelPlaylists(session?.user.id ?? '', channelId, getAccessToken);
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
      <StatusView status="loading" message="Loading playlists…" />
    );
  }

  return (
    <FlatList
      key={TV_VIDEO_GRID_COLUMNS}
      data={state.value}
      keyExtractor={(playlist) => playlist.playlistId}
      numColumns={TV_VIDEO_GRID_COLUMNS}
      // Focus reaches the next item in one press even when it is fully off screen (see TvVideoRow).
      snapToAlignment="item"
      removeClippedSubviews={false}
      renderItem={({ item }) => <TvPlaylistCard playlist={item} onPress={openPlaylist} />}
      ListEmptyComponent={
        <Text style={styles.emptyMessage}>This channel has no public playlists.</Text>
      }
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={styles.gridContent}
    />
  );
}

const styles = StyleSheet.create({
  gridContent: {
    gap: tvSpacing.large,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingVertical: tvSpacing.screenVertical,
  },
  gridRow: {
    gap: tvSpacing.medium,
  },
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
