import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { CollectionRow } from '@/components/CollectionRow';
import { IconButton } from '@/components/IconButton';
import { ListStatus } from '@/components/ListStatus';
import { NameSheet } from '@/components/NameSheet';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import { LIST_NAME_FIELD } from '@/features/savedLists/savedVideoLists';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import {
  useDeviceCollections,
  useYoutubeCollections,
  type VideoCollection,
} from '@/features/yourList/useVideoCollections';
import { colors, spacing } from '@/theme/colors';

const NO_DEVICE_LISTS_MESSAGE =
  'Videos you start and don’t finish show up here for 30 days. Tap the save button on any ' +
  'video to start a list, such as Watch later, or tap + to create one here.';

type CollectionSection = {
  key: 'device' | 'youtube';
  data: VideoCollection[];
};

/**
 * The Your list tab: every list of videos as a stacked thumbnail, like the Topics tab. First the
 * ones kept on this phone (videos to finish and the user's saved lists), then, set apart, the
 * user's YouTube playlists. Tapping one opens its videos.
 */
export function YourListScreen() {
  const device = useDeviceCollections(getThumbnailUrl);
  const youtube = useYoutubeCollections();
  const [isNewListSheetVisible, setIsNewListSheetVisible] = useState(false);
  const { createList } = useSavedVideoLists();

  const sections = useMemo<CollectionSection[]>(
    () => [
      { key: 'device', data: device.collections },
      { key: 'youtube', data: youtube.collections },
    ],
    [device.collections, youtube.collections],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <SectionList
        sections={sections}
        keyExtractor={(collection) => collection.key}
        renderItem={({ item: collection }) => (
          <CollectionRow
            name={collection.name}
            details={collection.details}
            imageUrl={collection.coverUrl}
            iconName={collection.iconName}
            accessibilityHint="Opens the videos of this list"
            onPress={() => router.push(collection.href)}
          />
        )}
        renderSectionHeader={({ section }) =>
          section.key === 'device' ? (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                On this phone
              </Text>
              <IconButton
                iconName="bookmark-plus-outline"
                color={colors.accent}
                accessibilityLabel="Create a list"
                onPress={() => setIsNewListSheetVisible(true)}
              />
            </View>
          ) : (
            <View style={styles.youtubeSectionHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                Your YouTube lists
              </Text>
              <RefreshProblemText
                problem={youtube.problem}
                listedThings="playlists"
                style={styles.problem}
              />
            </View>
          )
        }
        renderSectionFooter={({ section }) =>
          section.key === 'device' ? (
            device.isLoaded && section.data.length === 0 ? (
              <ListStatus status="empty" message={NO_DEVICE_LISTS_MESSAGE} />
            ) : null
          ) : (
            <YoutubeSectionStatus state={youtube.state} onRetry={youtube.refresh} />
          )
        }
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              Your list
            </Text>
            <Text style={styles.subtitle}>Videos to finish, your saved lists and playlists</Text>
          </View>
        }
        refreshControl={
          <AccentRefreshControl refreshing={youtube.isRefreshing} onRefresh={youtube.refresh} />
        }
        contentContainerStyle={styles.content}
      />

      <NameSheet
        {...LIST_NAME_FIELD}
        isVisible={isNewListSheetVisible}
        title="New list"
        submitLabel="Create"
        onSubmit={createList}
        onClose={() => setIsNewListSheetVisible(false)}
      />
    </SafeAreaView>
  );
}

function getThumbnailUrl(video: ChannelVideo): string | null {
  return video.thumbnailUrl;
}

type YoutubeSectionStatusProps = {
  state: ReturnType<typeof useYoutubeCollections>['state'];
  onRetry: () => void;
};

/** What shows in place of the playlists while there are none. */
function YoutubeSectionStatus({ state, onRetry }: YoutubeSectionStatusProps) {
  switch (state.status) {
    case 'loading':
      return <ListStatus status="loading" />;
    case 'failed':
      return <ListStatus status="failed" errorMessage={state.errorMessage} onRetry={onRetry} />;
    case 'loaded':
      return state.value.length === 0 ? (
        <ListStatus status="empty" message="You have no playlists on YouTube." />
      ) : null;
  }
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
    marginTop: spacing.medium,
  },
  // The line sets YouTube's playlists apart from the lists kept in the app.
  youtubeSectionHeader: {
    gap: spacing.extraSmall,
    marginTop: spacing.large,
    marginHorizontal: spacing.medium,
    marginBottom: spacing.small,
    paddingTop: spacing.large,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  problem: {
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
});
