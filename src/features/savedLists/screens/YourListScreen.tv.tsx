import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useUnfinishedVideos } from '@/features/player/WatchProgressProvider';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import {
  TvVideoRowList,
  type TvVideoRowData,
} from '@/features/videos/components/tv/TvVideoRowList';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';

/**
 * Your list on Google TV: videos started and not finished, then one row per saved list
 * (such as Watch later). Lists are created and edited on the phone.
 */
export function YourListScreen() {
  const unfinishedVideos = useUnfinishedVideos();
  const { library } = useSavedVideoLists();
  const { playVideo } = useWatchQueue();
  const now = useCurrentTime();

  const continueWatchingVideos = useMemo<QueuedVideo[]>(
    () => unfinishedVideos.map(({ video }) => video),
    [unfinishedVideos],
  );
  const rows = useMemo<TvVideoRowData[]>(
    () => [
      ...(continueWatchingVideos.length > 0
        ? [{ key: 'continueWatching', title: 'Continue watching', videos: continueWatchingVideos }]
        : []),
      ...library.lists
        .filter((list) => list.videos.length > 0)
        .map((list) => ({ key: list.id, title: list.name, videos: list.videos })),
    ],
    [continueWatchingVideos, library.lists],
  );

  return (
    <View style={styles.screen}>
      <TvVideoRowList
        rows={rows}
        now={now}
        onPlay={playVideo}
        header={
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              Your list
            </Text>
            <Text style={styles.subtitle}>Videos to finish and your saved lists</Text>
          </View>
        }
        emptyContent={
          <Text style={styles.emptyMessage}>
            Videos you start and don’t finish show up here, followed by the lists you save videos
            to.
          </Text>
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
    paddingHorizontal: tvSpacing.large,
    paddingBottom: tvSpacing.large,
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
  emptyMessage: {
    paddingHorizontal: tvSpacing.large,
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
