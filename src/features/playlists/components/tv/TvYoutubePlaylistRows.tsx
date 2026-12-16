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
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

/** The user's YouTube playlists in the player's save panel, each with a checkbox. */
export function TvYoutubePlaylistRows({ videoId }: { videoId: string }) {
  const { t } = useTranslation();
  const { getAccessToken } = useAuth();
  const { state } = useUserPlaylists(getAccessToken);
  const [message, setMessage] = useState<string | null>(null);

  if (state.status === 'loading') {
    return <Text style={tvSidePanelStyles.note}>{t('common.loading')}</Text>;
  }

  if (state.status === 'failed') {
    return <Text style={tvSidePanelStyles.error}>{state.errorMessage}</Text>;
  }

  if (state.value.length === 0) {
    return <Text style={tvSidePanelStyles.note}>{t('playlists.youHaveNone')}</Text>;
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
  const { t } = useTranslation();
  const { status, toggle } = usePlaylistMembership(playlist, videoId, onMessage);

  return (
    <TvCheckRow
      label={playlist.title}
      isChecked={status === 'saved'}
      detail={describeStatus(status, t)}
      onPress={toggle}
    />
  );
}

/** The panel is narrow, so a row says more than its name only when there is something to know. */
function describeStatus(status: PlaylistMembershipStatus, t: TFunction): string | undefined {
  switch (status) {
    case 'loading':
      return '…';
    case 'changing':
      return t('playlists.updating');
    case 'unknown':
      return t('common.tryAgain');
    default:
      return undefined;
  }
}
