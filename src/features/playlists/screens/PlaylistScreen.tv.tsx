import { StyleSheet, Text, View } from 'react-native';

import { TvPagedVideoGrid } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { colors } from '@/theme/colors';
import { tvFontSizes } from '@/theme/tvTheme';

import { usePlaylistScreen } from '../usePlaylistScreen';

/** A channel's playlist on Google TV, in its own order, as a grid. */
export function PlaylistScreen() {
  const { title, owningChannel, videos, getVideoChannel } = usePlaylistScreen();

  return (
    <View style={styles.screen}>
      <TvPagedVideoGrid
        pagedVideos={videos}
        getVideoChannel={getVideoChannel}
        emptyMessage="This playlist has no public videos."
        header={
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {owningChannel ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {owningChannel.title}
              </Text>
            ) : null}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
