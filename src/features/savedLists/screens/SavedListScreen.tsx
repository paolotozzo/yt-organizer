import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { showAlert } from '@/components/appAlert';
import { IconButton } from '@/components/IconButton';
import { NameSheet } from '@/components/NameSheet';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { usePlayVideo } from '@/features/player/WatchQueueProvider';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import {
  LIST_NAME_FIELD,
  findSavedVideoList,
  type SavedVideo,
  type SavedVideoList,
} from '@/features/savedLists/savedVideoLists';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { VideoCard, type VideoCardAction } from '@/features/videos/components/VideoCard';
import { useVideoGrid, VideoGridCell } from '@/features/videos/components/videoGrid';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';
import { openProScreen } from '@/features/pro/openProScreen';
import { useTranslation } from 'react-i18next';

/** One of the user's lists: its videos, newest saved first, plus rename and delete. */
export function SavedListScreen() {
  const { t } = useTranslation();
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const { library } = useSavedVideoLists();
  const list = findSavedVideoList(library, listId);

  if (!list) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenTopBar title={t('savedLists.notFoundTitle')} />
        <Text style={styles.emptyHint}>{t('savedLists.notFoundMessage')}</Text>
      </SafeAreaView>
    );
  }

  return <SavedListContents list={list} />;
}

function SavedListContents({ list }: { list: SavedVideoList }) {
  const { t } = useTranslation();
  const { renameList, deleteList, removeVideoFromList, isListEditable } = useSavedVideoLists();
  const isEditable = isListEditable(list.id);
  const [isRenameSheetVisible, setIsRenameSheetVisible] = useState(false);
  const now = useCurrentTime();
  const listBottomPadding = useNavigationBarClearance(spacing.extraLarge);
  const grid = useVideoGrid();

  const playVideo = usePlayVideo();
  const openVideo = useCallback(
    (video: ChannelVideo) => playVideo(video.videoId, list.videos),
    [list.videos, playVideo],
  );
  // Read-only on Free: the button explains the lock instead of removing.
  const removeAction = useMemo<VideoCardAction>(
    () =>
      isEditable
        ? {
            iconName: 'bookmark-remove-outline',
            label: t('savedLists.removeFromList'),
            onPress: (video) => removeVideoFromList(list.id, video.videoId),
          }
        : { iconName: 'lock-outline', label: t('pro.listReadOnly'), onPress: openProScreen },
    [isEditable, list.id, removeVideoFromList, t],
  );

  function confirmDelete() {
    showAlert(t('savedLists.deleteTitle', { name: list.name }), t('savedLists.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          router.back();
          deleteList(list.id);
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar title={list.name} subtitle={formatVideoCount(list.videos.length)}>
        {isEditable ? (
          <>
            <IconButton
          iconName="pencil-outline"
          accessibilityLabel={t('savedLists.rename')}
          onPress={() => setIsRenameSheetVisible(true)}
        />
        <IconButton
          iconName="trash-can-outline"
          color={colors.danger}
          accessibilityLabel={t('savedLists.delete')}
          onPress={confirmDelete}
        />
          </>
        ) : (
          <IconButton
            iconName="lock-outline"
            accessibilityLabel={t('pro.listReadOnly')}
            onPress={openProScreen}
          />
        )}
      </ScreenTopBar>

      <FlashList
        // A new column count lays the list out again from the start.
        key={grid.columns}
        numColumns={grid.columns}
        data={list.videos}
        keyExtractor={(video) => video.videoId}
        renderItem={({ item: video }) => (
          <VideoGridCell isGrid={grid.isGrid}>
            <VideoCard
              video={video}
              channel={toChannelSummary(video)}
              now={now}
              onPress={openVideo}
              action={removeAction}
              isGridCell={grid.isGrid}
            />
          </VideoGridCell>
        )}
        contentContainerStyle={[grid.gridContentStyle, { paddingBottom: listBottomPadding }]}
        ListEmptyComponent={
          <Text style={styles.emptyHint}>{t('savedLists.emptyPhone')}</Text>
        }
      />

      <NameSheet
        {...LIST_NAME_FIELD}
        isVisible={isRenameSheetVisible}
        title={t('savedLists.rename')}
        submitLabel={t('common.save')}
        initialName={list.name}
        onSubmit={(proposedName) => renameList(list.id, proposedName)}
        onClose={() => setIsRenameSheetVisible(false)}
      />
      <NavigationBarScrim />
    </SafeAreaView>
  );
}

function toChannelSummary(video: SavedVideo) {
  return { title: video.channelTitle, thumbnailUrl: video.channelThumbnailUrl };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  emptyHint: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    padding: spacing.large,
    textAlign: 'center',
  },
});
