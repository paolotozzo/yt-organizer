import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, type ReactElement } from 'react';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { ListStatus } from '@/components/ListStatus';
import { useAuth } from '@/features/auth/AuthProvider';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import type { ChannelPlaylist } from '@/features/playlists/channelPlaylist';
import { useChannelPlaylists } from '@/features/playlists/useChannelPlaylists';
import { spacing } from '@/theme/colors';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';

import { ChannelPlaylistRow } from './ChannelPlaylistRow';
import { useTranslation } from 'react-i18next';

type ChannelPlaylistListProps = {
  channelId: string;
  /** Scrolls with the list, above the playlists. */
  header?: ReactElement;
};

/** A channel's Playlists tab. Tapping a playlist opens its videos. */
export function ChannelPlaylistList({ channelId, header }: ChannelPlaylistListProps) {
  const { t } = useTranslation();
  const { getAccessToken } = useAuth();
  const playlists = useChannelPlaylists(channelId, getAccessToken);
  const { state } = playlists;
  const listBottomPadding = useNavigationBarClearance(spacing.extraLarge);

  const openPlaylist = useCallback(
    (playlist: ChannelPlaylist) =>
      router.push({
        pathname: '/playlists/[playlistId]',
        params: { playlistId: playlist.playlistId, title: playlist.title, channelId },
      }),
    [channelId],
  );

  return (
    <FlashList
      data={state.status === 'loaded' ? state.value : NO_PLAYLISTS}
      keyExtractor={(playlist) => playlist.playlistId}
      renderItem={({ item: playlist }) => (
        <ChannelPlaylistRow playlist={playlist} onPress={openPlaylist} />
      )}
      ListHeaderComponent={
        <>
          {header}
          <RefreshProblemText problem={playlists.problem} listedThings="playlists" />
        </>
      }
      // The header grows once the channel details and banner arrive; keeping the visible
      // item in place would then scroll the banner out of view on first load.
      maintainVisibleContentPosition={{ disabled: true }}
      contentContainerStyle={{ paddingBottom: listBottomPadding }}
      refreshControl={
        <AccentRefreshControl refreshing={playlists.isRefreshing} onRefresh={playlists.refresh} />
      }
      ListEmptyComponent={
        state.status === 'loading' ? (
          <ListStatus status="loading" />
        ) : state.status === 'failed' ? (
          <ListStatus
            status="failed"
            errorMessage={state.errorMessage}
            onRetry={playlists.refresh}
          />
        ) : (
          <ListStatus status="empty" message={t('playlists.channelHasNone')} />
        )
      }
    />
  );
}

const NO_PLAYLISTS: ChannelPlaylist[] = [];
