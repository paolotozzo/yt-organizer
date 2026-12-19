import { useCallback, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { openProScreen } from '@/features/pro/openProScreen';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';
import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import { YoutubeApiError } from '@/features/youtube/youtubeApiClient';
import type { YoutubeResourceDefinition } from '@/features/youtube/youtubeResource';
import { useYoutubeResourceStore } from '@/features/youtube/YoutubeResourcesProvider';
import type { YoutubeResourceStore } from '@/features/youtube/youtubeResourceStore';

import { isPlaylistContents, type PlaylistItemReference } from './playlistContents';
import {
  addVideoToPlaylist,
  fetchPlaylistContents,
  findVideoInPlaylist,
  removePlaylistItem,
} from './playlistItemsApi';
import type { UserPlaylist } from './userPlaylist';
import { defineUserPlaylists } from './useUserPlaylists';
import { i18n } from '@/i18n/i18n';

export type PlaylistMembershipStatus =
  | 'loading'
  /** The playlist's videos couldn't be loaded; toggling tries again. */
  | 'unknown'
  | 'notSaved'
  | 'saved'
  | 'changing';

type PlaylistMembership = {
  status: PlaylistMembershipStatus;
  /** Adds the video to the playlist, or takes it out when it is in it. */
  toggle: () => void;
};

/**
 * Whether a video is in one of the user's YouTube playlists, and the switch to change that.
 *
 * The playlist's videos are cached (1 quota unit per 50), so opening the choice of playlists
 * again, for this video or any other, costs nothing. Adding or removing costs 50 units each.
 * YouTube would happily keep duplicates, so before adding it is asked whether the playlist holds
 * the video by now (1 unit), in case it was saved elsewhere since the videos were cached.
 *
 * `onMessage` gets what went wrong, or null when a new change starts. It must be stable.
 */
export function usePlaylistMembership(
  playlist: UserPlaylist,
  videoId: string,
  onMessage: (message: string | null) => void,
): PlaylistMembership {
  const { playlistId, title } = playlist;
  const { getAccessToken } = useAuth();
  const store = useYoutubeResourceStore();
  const [isChanging, setIsChanging] = useState(false);
  const { state, refresh } = useYoutubeResource(definePlaylistContents(playlist, getAccessToken));
  const contents = state.status === 'loaded' ? state.value : null;
  const savedItems = useMemo(
    () => contents?.filter((item) => item.videoId === videoId) ?? [],
    [contents, videoId],
  );

  const addVideo = useCallback(async () => {
    const accessToken = await getAccessToken();
    const itemsFound = await findVideoInPlaylist(accessToken, playlistId, videoId);

    if (itemsFound.length > 0) {
      await recordFoundItems(store, playlistId, itemsFound);
      onMessage(i18n.t('playlists.alreadyIn', { title }));
      return;
    }

    await recordAddedItem(
      store,
      playlistId,
      await addVideoToPlaylist(accessToken, playlistId, videoId),
    );
  }, [getAccessToken, onMessage, playlistId, store, title, videoId]);

  const removeVideo = useCallback(async () => {
    const accessToken = await getAccessToken();

    // Usually one; a video added twice on YouTube has an item for each time.
    for (const { itemId } of savedItems) {
      await removePlaylistItem(accessToken, itemId);
      await recordRemovedItem(store, playlistId, itemId);
    }
  }, [getAccessToken, playlistId, savedItems, store]);

  const changeMembership = useCallback(async () => {
    onMessage(null);
    setIsChanging(true);
    // Keeps both loaded until the change is recorded, even if the choice closes meanwhile.
    const releaseContents = store.watch(definePlaylistContents(playlist, getAccessToken));
    const releasePlaylists = store.watch(defineUserPlaylists(getAccessToken));

    try {
      await (savedItems.length > 0 ? removeVideo() : addVideo());
    } catch (error) {
      onMessage(
        error instanceof YoutubeApiError
          ? error.message
          : i18n.t('playlists.changeFailed', { title }),
      );
      console.warn('Could not change whether a playlist has the video', error);
    } finally {
      releaseContents();
      releasePlaylists();
      setIsChanging(false);
    }
  }, [addVideo, getAccessToken, onMessage, playlist, removeVideo, savedItems, store, title]);

  const status = isChanging
    ? 'changing'
    : state.status === 'loading'
      ? 'loading'
      : state.status === 'failed'
        ? 'unknown'
        : savedItems.length > 0
          ? 'saved'
          : 'notSaved';

  const { access } = useProAccess();
  const toggle = useCallback(() => {
    // Saving to YouTube playlists costs quota and is part of Pro.
    if (!access.hasFullAccess) {
      openProScreen();
    } else if (status === 'unknown') {
      refresh();
    } else if (status === 'saved' || status === 'notSaved') {
      changeMembership();
    }
  }, [access.hasFullAccess, changeMembership, refresh, status]);

  return { status, toggle };
}

function definePlaylistContents(
  { playlistId, itemCount }: UserPlaylist,
  getAccessToken: () => Promise<string>,
): YoutubeResourceDefinition<PlaylistItemReference[]> {
  return {
    entryName: youtubeCacheEntryNames.playlistContents(playlistId),
    maxAgeMilliseconds: youtubeCacheMaxAge.playlistContents,
    isValidValue: isPlaylistContents,
    // An empty playlist needs no request.
    fetchFreshValue: async () =>
      itemCount === 0 ? [] : fetchPlaylistContents(await getAccessToken(), playlistId),
    fallbackErrorMessage: i18n.t('errors.checkPlaylist'),
  };
}

/** The video was in the playlist already, so the playlist's video count was right. */
function recordFoundItems(
  store: YoutubeResourceStore,
  playlistId: string,
  items: PlaylistItemReference[],
): Promise<void> {
  return updateContents(store, playlistId, (contents) => [...contents, ...items]);
}

async function recordAddedItem(
  store: YoutubeResourceStore,
  playlistId: string,
  item: PlaylistItemReference,
): Promise<void> {
  await updateContents(store, playlistId, (contents) => [...contents, item]);
  await recordCountChange(store, playlistId, 1);
}

async function recordRemovedItem(
  store: YoutubeResourceStore,
  playlistId: string,
  itemId: string,
): Promise<void> {
  await updateContents(store, playlistId, (contents) =>
    contents.filter((item) => item.itemId !== itemId),
  );
  await recordCountChange(store, playlistId, -1);
}

function updateContents(
  store: YoutubeResourceStore,
  playlistId: string,
  update: (contents: PlaylistItemReference[]) => PlaylistItemReference[],
): Promise<void> {
  return store.updateLoadedValue(youtubeCacheEntryNames.playlistContents(playlistId), update, {
    shouldCache: true,
  });
}

/** Also has the playlist's own screen fetch its videos again when it opens. */
async function recordCountChange(
  store: YoutubeResourceStore,
  playlistId: string,
  change: 1 | -1,
): Promise<void> {
  await store.updateLoadedValue<UserPlaylist[]>(
    youtubeCacheEntryNames.playlists,
    (playlists) =>
      playlists.map((playlist) =>
        playlist.playlistId === playlistId
          ? { ...playlist, itemCount: Math.max(0, playlist.itemCount + change) }
          : playlist,
      ),
    { shouldCache: true },
  );
  await store.invalidate(youtubeCacheEntryNames.playlistVideos(playlistId));
}
