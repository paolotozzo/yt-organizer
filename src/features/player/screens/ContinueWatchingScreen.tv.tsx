import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { TvScreenHeading } from '@/components/tv/TvScreenHeading';
import { useUnfinishedVideos } from '@/features/player/WatchProgressProvider';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { TvVideoGrid } from '@/features/videos/components/tv/TvVideoGrid';
import { colors } from '@/theme/colors';

/** Every video started and not finished on Google TV, last played first, as a grid. */
export function ContinueWatchingScreen() {
  const unfinishedVideos = useUnfinishedVideos();
  const videos = useMemo(() => unfinishedVideos.map(({ video }) => video), [unfinishedVideos]);

  return (
    <View style={styles.screen}>
      <TvVideoGrid
        videos={videos}
        emptyMessage="Videos you start and don’t finish show up here for 30 days."
        header={
          <TvScreenHeading title="Continue watching" subtitle={formatVideoCount(videos.length)} />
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
});
