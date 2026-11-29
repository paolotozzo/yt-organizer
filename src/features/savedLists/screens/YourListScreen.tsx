import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { ListStatus } from '@/components/ListStatus';
import { NameSheet } from '@/components/NameSheet';
import { UnfinishedVideoRow } from '@/features/player/components/UnfinishedVideoRow';
import {
  useUnfinishedVideos,
  useWatchProgress,
} from '@/features/player/WatchProgressProvider';
import { useWatchQueue } from '@/features/player/WatchQueueProvider';
import type { UnfinishedVideo } from '@/features/player/watchProgress';
import { SavedListRow } from '@/features/savedLists/components/SavedListRow';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import { LIST_NAME_FIELD } from '@/features/savedLists/savedVideoLists';
import { colors, spacing } from '@/theme/colors';

const NO_UNFINISHED_VIDEOS_MESSAGE =
  'Videos you start in the app and don’t finish show up here for 30 days, so you can pick ' +
  'them up later.';
const NO_SAVED_LISTS_MESSAGE =
  'No lists yet. Tap the save button on any video to start one, such as Watch later, or tap + ' +
  'to create one here.';

/**
 * The Your list tab: videos the user started and didn't finish, then their own saved lists
 * (such as Watch later). Everything here is kept on the phone.
 */
export default function YourListScreen() {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Your list
          </Text>
          <Text style={styles.subtitle}>Saved on this phone</Text>
        </View>

        <ContinueWatchingSection />
        <SavedListsSection />
      </ScrollView>
    </SafeAreaView>
  );
}

function ContinueWatchingSection() {
  const { removeFromContinueWatching } = useWatchProgress();
  const unfinishedVideos = useUnfinishedVideos();
  const { playVideo } = useWatchQueue();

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
    <>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Continue watching
        </Text>
      </View>
      {unfinishedVideos.length === 0 ? (
        <ListStatus status="empty" message={NO_UNFINISHED_VIDEOS_MESSAGE} />
      ) : (
        unfinishedVideos.map((unfinishedVideo) => (
          <UnfinishedVideoRow
            key={unfinishedVideo.video.videoId}
            unfinishedVideo={unfinishedVideo}
            onPress={continueVideo}
            onRemove={removeVideo}
          />
        ))
      )}
    </>
  );
}

function SavedListsSection() {
  const { library, createList } = useSavedVideoLists();
  const [isNewListSheetVisible, setIsNewListSheetVisible] = useState(false);

  return (
    <>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Saved lists
        </Text>
        <IconButton
          iconName="bookmark-plus-outline"
          color={colors.accent}
          accessibilityLabel="Create a list"
          onPress={() => setIsNewListSheetVisible(true)}
        />
      </View>
      {library.lists.length === 0 ? (
        <ListStatus status="empty" message={NO_SAVED_LISTS_MESSAGE} />
      ) : (
        <View style={styles.savedLists}>
          {library.lists.map((list) => (
            <SavedListRow
              key={list.id}
              list={list}
              onPress={() =>
                router.push({ pathname: '/lists/[listId]', params: { listId: list.id } })
              }
            />
          ))}
        </View>
      )}

      <NameSheet
        {...LIST_NAME_FIELD}
        isVisible={isNewListSheetVisible}
        title="New list"
        submitLabel="Create"
        onSubmit={createList}
        onClose={() => setIsNewListSheetVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.extraLarge,
  },
  header: {
    gap: 2,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.small,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
    paddingHorizontal: spacing.medium,
    marginTop: spacing.large,
    marginBottom: spacing.small,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  savedLists: {
    paddingHorizontal: spacing.small,
  },
});
