import { FlashList } from '@shopify/flash-list';
import { useCallback } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardGrid } from '@/components/CardGrid';
import { ListStatus } from '@/components/ListStatus';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { UnfinishedVideoRow } from '@/features/player/components/UnfinishedVideoRow';
import { useUnfinishedVideos, useWatchProgress } from '@/features/player/WatchProgressProvider';
import { usePlayVideo } from '@/features/player/WatchQueueProvider';
import type { UnfinishedVideo } from '@/features/player/watchProgress';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { VIDEO_TILE_TARGET_WIDTH, VideoTile } from '@/features/videos/components/VideoTile';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { DESKTOP_PAGE_PADDING } from '@/features/layout/DesktopPageHeader';
import { describeUnfinishedVideo } from '@/features/player/describeUnfinishedVideo';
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

  const { isDesktop } = useDesktopLayout();
  const topBar = (
    <ScreenTopBar
      title={t('yourList.continueWatching')}
      subtitle={formatVideoCount(unfinishedVideos.length)}
    />
  );
  const emptyStatus = <ListStatus status="empty" message={t('player.continueEmptyPhone')} />;

  // The desktop layout shows the videos as cards across the window, not as one narrow list.
  if (isDesktop) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        {topBar}
        <ScrollView contentContainerStyle={styles.desktopContent}>
          {unfinishedVideos.length === 0 ? (
            emptyStatus
          ) : (
            <CardGrid
              items={unfinishedVideos}
              keyExtractor={({ video }) => video.videoId}
              targetCardWidth={VIDEO_TILE_TARGET_WIDTH}
              renderCard={(unfinishedVideo) => (
                <VideoTile
                  videoId={unfinishedVideo.video.videoId}
                  thumbnailUrl={unfinishedVideo.video.thumbnailUrl}
                  title={unfinishedVideo.video.title}
                  details={describeUnfinishedVideo(unfinishedVideo)}
                  accessibilityHint={t('home.continueHint')}
                  onPress={() => continueVideo(unfinishedVideo)}
                  action={{
                    iconName: 'close',
                    accessibilityLabel: t('player.removeFromContinue', {
                      title: unfinishedVideo.video.title,
                    }),
                    onPress: () => removeVideo(unfinishedVideo),
                  }}
                />
              )}
            />
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {topBar}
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
        ListEmptyComponent={emptyStatus}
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
  desktopContent: {
    // Lined up with the back arrow above, as the video grids of the other pushed screens are.
    paddingHorizontal: spacing.large,
    paddingTop: spacing.small,
    paddingBottom: DESKTOP_PAGE_PADDING * 2,
  },
});
