import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { PagedVideoList } from '@/features/videos/components/PagedVideoList';
import { colors } from '@/theme/colors';

import { usePlaylistScreen } from '../usePlaylistScreen';

/** A channel's playlist or one of the user's own, in its own order. Its videos may come from other channels. */
export function PlaylistScreen() {
  const { title, owningChannel, videos, getVideoChannel } = usePlaylistScreen();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar title={title} subtitle={owningChannel?.title} />
      <PagedVideoList
        pagedVideos={videos}
        getVideoChannel={getVideoChannel}
        emptyMessage="This playlist has no videos to show."
      />
      <NavigationBarScrim />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
