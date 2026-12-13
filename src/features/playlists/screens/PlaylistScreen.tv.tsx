import { StyleSheet, View } from 'react-native';

import { TvScreenHeading } from '@/components/tv/TvScreenHeading';
import { TvPagedVideoGrid } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { colors } from '@/theme/colors';

import { usePlaylistScreen } from '../usePlaylistScreen';

/** A channel's playlist or one of the user's own on Google TV, in its own order, as a grid. */
export function PlaylistScreen() {
  const { title, owningChannel, videos, getVideoChannel } = usePlaylistScreen();

  return (
    <View style={styles.screen}>
      <TvPagedVideoGrid
        pagedVideos={videos}
        getVideoChannel={getVideoChannel}
        emptyMessage="This playlist has no videos to show."
        header={<TvScreenHeading title={title} subtitle={owningChannel?.title} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
