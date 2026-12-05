import { useCallback, useState } from 'react';

import { YoutubeApiError } from '@/features/youtube/youtubeApiClient';

import { addVideoToPlaylist, isVideoInPlaylist } from './playlistsApi';
import type { UserPlaylist } from './userPlaylist';

export type PlaylistSaveStatus = 'saving' | 'saved';

type SaveTarget = Pick<UserPlaylist, 'playlistId' | 'title'>;

type SaveToPlaylists = {
  saveStatusByPlaylistId: ReadonlyMap<string, PlaylistSaveStatus>;
  errorMessage: string | null;
  /** Set when a tapped playlist turned out to hold the video already, e.g. "Already in Music." */
  noticeMessage: string | null;
  /** Adds the video to the playlist, unless it is already in it or being added. */
  saveToPlaylist: (playlist: SaveTarget) => Promise<void>;
};

/**
 * Adds one video to the user's playlists without ever adding it twice. YouTube itself would
 * happily keep duplicates, so before each insert (50 quota units) it asks YouTube whether the
 * playlist already holds the video (1 unit), which also catches saves from earlier sessions.
 */
export function useSaveToPlaylists(
  videoId: string,
  getAccessToken: () => Promise<string>,
  onSaved: (playlistId: string) => void,
): SaveToPlaylists {
  const [saveStatusByPlaylistId, setSaveStatusByPlaylistId] = useState<
    ReadonlyMap<string, PlaylistSaveStatus>
  >(new Map());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const setSaveStatus = useCallback((playlistId: string, status: PlaylistSaveStatus | null) => {
    setSaveStatusByPlaylistId((currentStatuses) => {
      const nextStatuses = new Map(currentStatuses);

      if (status) {
        nextStatuses.set(playlistId, status);
      } else {
        nextStatuses.delete(playlistId);
      }

      return nextStatuses;
    });
  }, []);

  const saveToPlaylist = useCallback(
    async ({ playlistId, title }: SaveTarget) => {
      if (saveStatusByPlaylistId.has(playlistId)) {
        return;
      }

      setErrorMessage(null);
      setNoticeMessage(null);
      setSaveStatus(playlistId, 'saving');

      try {
        const wasAdded = await addVideoUnlessPresent(await getAccessToken(), playlistId, videoId);
        setSaveStatus(playlistId, 'saved');

        if (wasAdded) {
          onSaved(playlistId);
        } else {
          setNoticeMessage(`Already in ${title}.`);
        }
      } catch (error) {
        setSaveStatus(playlistId, null);
        setErrorMessage(
          error instanceof YoutubeApiError ? error.message : 'Could not save the video. Try again.',
        );
        console.warn('Could not add the video to a playlist', error);
      }
    },
    [getAccessToken, onSaved, saveStatusByPlaylistId, setSaveStatus, videoId],
  );

  return {
    saveStatusByPlaylistId,
    errorMessage,
    noticeMessage,
    saveToPlaylist,
  };
}

/** Returns false, without spending 50 units, when the playlist already holds the video. */
async function addVideoUnlessPresent(
  accessToken: string,
  playlistId: string,
  videoId: string,
): Promise<boolean> {
  if (await isVideoInPlaylist(accessToken, playlistId, videoId)) {
    return false;
  }

  await addVideoToPlaylist(accessToken, playlistId, videoId);
  return true;
}
