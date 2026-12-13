import { useState } from 'react';
import { Text } from 'react-native';

import { TvCheckRow } from '@/components/tv/TvListRow';
import { useAuth } from '@/features/auth/AuthProvider';
import { tvSidePanelStyles } from '@/features/player/components/tv/tvSidePanelStyles';
import {
  usePlaylistMembership,
  type PlaylistMembershipStatus,
} from '@/features/playlists/usePlaylistMembership';
import type { UserPlaylist } from '@/features/playlists/userPlaylist';
import { useUserPlaylists } from '@/features/playlists/useUserPlaylists';

/** The user's YouTube playlists in the player's save panel, each with a checkbox. */
export function TvYoutubePlaylistRows({ videoId }: { videoId: string }) {
  const { getAccessToken } = useAuth();
  const { state } = useUserPlaylists(getAccessToken);
  const [message, setMessage] = useState<string | null>(null);

  if (state.status === 'loading') {
    return <Text style={tvSidePanelStyles.note}>Loading…</Text>;
  }

  if (state.status === 'failed') {
    return <Text style={tvSidePanelStyles.error}>{state.errorMessage}</Text>;
  }

  if (state.value.length === 0) {
    return <Text style={tvSidePanelStyles.note}>You have no YouTube playlists.</Text>;
  }

  return (
    <>
      {message ? <Text style={tvSidePanelStyles.error}>{message}</Text> : null}
      {state.value.map((playlist) => (
        <PlaylistRow
          key={playlist.playlistId}
          playlist={playlist}
          videoId={videoId}
          onMessage={setMessage}
        />
      ))}
    </>
  );
}

type PlaylistRowProps = {
  playlist: UserPlaylist;
  videoId: string;
  onMessage: (message: string | null) => void;
};

function PlaylistRow({ playlist, videoId, onMessage }: PlaylistRowProps) {
  const { status, toggle } = usePlaylistMembership(playlist, videoId, onMessage);

  return (
    <TvCheckRow
      label={playlist.title}
      isChecked={status === 'saved'}
      detail={STATUS_DETAILS[status]}
      onPress={toggle}
    />
  );
}

/** The panel is narrow, so a row says more than its name only when there is something to know. */
const STATUS_DETAILS: Partial<Record<PlaylistMembershipStatus, string>> = {
  loading: '…',
  changing: 'Updating…',
  unknown: 'Try again',
};
