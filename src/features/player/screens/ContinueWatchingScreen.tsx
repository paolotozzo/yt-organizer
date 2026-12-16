import { FlashList } from '@shopify/flash-list';
import { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ListStatus } from '@/components/ListStatus';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { UnfinishedVideoRow } from '@/features/player/components/UnfinishedVideoRow';
import { useUnfinishedVideos, useWatchProgress } from '@/features/player/WatchProgressProvider';
import { usePlayVideo } from '@/features/player/WatchQueueProvider';
import type { UnfinishedVideo } from '@/features/player/watchProgress';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { colors, spacing } from '@/theme/colors';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';
import { useTranslation } from 'react-i18next';

/** Every video started and not finished, last played first. Each can be taken off the list. */
export function ContinueWatchingScreen() {
  const { t } = useTranslation();
  const { removeFromContinueWatching } = useWatchProgress();
  const unfinishedVideos = useUnfinishedVideos();
  const playVideo = usePlayVideo();
  const listBottomPadding = useNavigationBarClearance(spacing.extraLarge);

  const continueVideo = useCallback(
    ({ video }: UnfinishedVideo) =>
      playVideo(
        video.videoId,
        unfinishedVideos.map((unfinishedVideo) => unfinishedVideo.video),
      ),
    [playVideo, unfinishedVideos],
  );
  const removeVideo = useCallback(
    ({ video }: UnfinishedVideo) => removeFromContinueWatching(video.videoId),
    [removeFromContinueWatching],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar
        title={t('yourList.continueWatching')}
        subtitle={formatVideoCount(unfinishedVideos.length)}
      />
      <FlashList
        data={unfinishedVideos}
        keyExtractor={({ video }) => video.videoId}
        renderItem={({ item: unfinishedVideo }) => (
          <UnfinishedVideoRow
            unfinishedVideo={unfinishedVideo}
            onPress={continueVideo}
            onRemove={removeVideo}
          />
        )}
        contentContainerStyle={{ paddingBottom: listBottomPadding }}
        ListEmptyComponent={
          <ListStatus
            status="empty"
            message={t('player.continueEmptyPhone')}
          />
        }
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
