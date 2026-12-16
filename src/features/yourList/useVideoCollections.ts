import type { Href } from 'expo-router';
import { useMemo } from 'react';

import type { IconName } from '@/components/IconButton';
import { useAuth } from '@/features/auth/AuthProvider';
import { useUnfinishedVideos, useWatchProgress } from '@/features/player/WatchProgressProvider';
import { describeUserPlaylist } from '@/features/playlists/describeUserPlaylist';
import type { UserPlaylist } from '@/features/playlists/userPlaylist';
import { useUserPlaylists } from '@/features/playlists/useUserPlaylists';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import type { SavedVideoList } from '@/features/savedLists/savedVideoLists';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { useAppLanguage } from '@/i18n/useAppLanguage';
import { i18n } from '@/i18n/i18n';

/** A list on the Your list screen, whatever it is made of; opening it shows its videos. */
export type VideoCollection = {
  key: string;
  name: string;
  details: string;
  videoCount: number;
  /** The thumbnail standing for the list; null when it has no videos. */
  coverUrl: string | null;
  iconName: IconName;
  /** The screen with its videos. */
  href: Href;
};

/** Which thumbnail of a video a screen uses. Must be stable. */
type GetCoverUrl = (video: ChannelVideo) => string | null;

/**
 * The lists kept on this device: videos to finish, when there are any, then the user's saved
 * lists in the order they were created. Each shows its latest video: the last played or saved.
 */
export function useDeviceCollections(getCoverUrl: GetCoverUrl): {
  collections: VideoCollection[];
  isLoaded: boolean;
} {
  const unfinishedVideos = useUnfinishedVideos();
  const { isLoaded: isProgressLoaded } = useWatchProgress();
  const { library, isLibraryLoaded } = useSavedVideoLists();
  const language = useAppLanguage();

  const collections = useMemo(() => {
    const savedLists = library.lists.map((list) => toSavedListCollection(list, getCoverUrl));

    return unfinishedVideos.length === 0
      ? savedLists
      : [
          toContinueWatchingCollection(
            unfinishedVideos.map(({ video }) => video),
            getCoverUrl,
          ),
          ...savedLists,
        ];
    // The language makes the names and counts again when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getCoverUrl, language, library.lists, unfinishedVideos]);

  return { collections, isLoaded: isProgressLoaded && isLibraryLoaded };
}

/**
 * The user's own YouTube playlists, in YouTube's order. Each shows the cover YouTube gives it,
 * which comes with the list of playlists and so costs no request per playlist.
 */
export function useYoutubeCollections() {
  const { getAccessToken } = useAuth();
  const { state, problem, isRefreshing, refresh } = useUserPlaylists(getAccessToken);
  const language = useAppLanguage();
  const collections = useMemo(
    () => (state.status === 'loaded' ? state.value.map(toYoutubePlaylistCollection) : []),
    // The language makes the counts again when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, language],
  );

  return { collections, state, problem, isRefreshing, refresh };
}

function toContinueWatchingCollection(
  videos: readonly ChannelVideo[],
  getCoverUrl: GetCoverUrl,
): VideoCollection {
  return {
    key: 'continueWatching',
    name: i18n.t('yourList.continueWatching'),
    details: formatVideoCount(videos.length),
    videoCount: videos.length,
    coverUrl: videos.length > 0 ? getCoverUrl(videos[0]) : null,
    iconName: 'play-circle-outline',
    href: '/continue-watching',
  };
}

function toSavedListCollection(list: SavedVideoList, getCoverUrl: GetCoverUrl): VideoCollection {
  return {
    key: `savedList:${list.id}`,
    name: list.name,
    details: formatVideoCount(list.videos.length),
    videoCount: list.videos.length,
    coverUrl: list.videos.length > 0 ? getCoverUrl(list.videos[0]) : null,
    iconName: 'bookmark-outline',
    href: { pathname: '/lists/[listId]', params: { listId: list.id } },
  };
}

function toYoutubePlaylistCollection(playlist: UserPlaylist): VideoCollection {
  return {
    key: `youtubePlaylist:${playlist.playlistId}`,
    name: playlist.title,
    details: describeUserPlaylist(playlist),
    videoCount: playlist.itemCount,
    coverUrl: playlist.thumbnailUrl,
    // A generic icon: YouTube's logo may only be used as its branding rules allow.
    iconName: 'playlist-play',
    href: {
      pathname: '/playlists/[playlistId]',
      params: { playlistId: playlist.playlistId, title: playlist.title },
    },
  };
}
