import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import { describePlaylistMembership } from '@/features/playlists/describeUserPlaylist';
import { usePlaylistMembership } from '@/features/playlists/usePlaylistMembership';
import type { UserPlaylist } from '@/features/playlists/userPlaylist';
import { useUserPlaylists } from '@/features/playlists/useUserPlaylists';
import { SaveTargetOption } from '@/features/videos/components/SaveTargetOption';
import { saveSheetStyles } from '@/features/videos/components/saveSheetStyles';
import { colors } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

/** The user's YouTube playlists in the save sheet, each with a checkbox. */
export function YoutubePlaylistsSection({ videoId }: { videoId: string }) {
  const { t } = useTranslation();
  const { getAccessToken } = useAuth();
  const { state, problem } = useUserPlaylists(getAccessToken);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <View style={saveSheetStyles.section}>
      <Text style={saveSheetStyles.sectionTitle}>{t('playlists.youtubePlaylists')}</Text>
      {message ? <Text style={saveSheetStyles.error}>{message}</Text> : null}
      <RefreshProblemText
        problem={problem}
        listedThings="playlists"
        style={saveSheetStyles.note}
      />
      {state.status === 'loading' ? (
        <ActivityIndicator color={colors.accent} style={saveSheetStyles.loading} />
      ) : state.status === 'failed' ? (
        <Text style={saveSheetStyles.error}>{state.errorMessage}</Text>
      ) : state.value.length === 0 ? (
        <Text style={saveSheetStyles.note}>{t('playlists.youHaveNone')}</Text>
      ) : (
        state.value.map((playlist) => (
          <PlaylistOption
            key={playlist.playlistId}
            playlist={playlist}
            videoId={videoId}
            onMessage={setMessage}
          />
        ))
      )}
    </View>
  );
}

type PlaylistOptionProps = {
  playlist: UserPlaylist;
  videoId: string;
  onMessage: (message: string | null) => void;
};

function PlaylistOption({ playlist, videoId, onMessage }: PlaylistOptionProps) {
  const { status, toggle } = usePlaylistMembership(playlist, videoId, onMessage);

  return (
    <SaveTargetOption
      title={playlist.title}
      details={describePlaylistMembership(playlist, status)}
      isSaved={status === 'saved'}
      isBusy={status === 'loading' || status === 'changing'}
      onToggle={toggle}
    />
  );
}
