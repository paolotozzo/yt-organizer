import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TVFocusGuideView, View } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvButton } from '@/components/tv/TvButton';
import { TvChip } from '@/components/tv/TvChip';
import { TvFocusRow } from '@/components/tv/TvFocusRow';
import { TvTextField } from '@/components/tv/TvTextField';
import { findFolder, type FolderLibrary } from '@/features/folders/folderLibrary';
import { getUnassignedChannels } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import {
  ALL_CHANNELS_FILTER,
  getChannelsForFilter,
  isSameChannelFilter,
  type ChannelFilter,
} from '@/features/inbox/channelFilter';
import { filterChannelsByName } from '@/features/inbox/channelNameSearch';
import { TvChannelCard } from '@/features/inbox/components/tv/TvChannelCard';
import { TvNewTopicDialog } from '@/features/inbox/components/tv/TvNewTopicDialog';
import { TvSortPicker } from '@/features/inbox/components/tv/TvSortPicker';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** Fits the content area of a 960 dp wide TV next to the side menu. */
const CHANNEL_GRID_COLUMNS = 5;

/**
 * The Google TV Home: the same organized inbox as the phone, with a channel search, the sort
 * order and a New topic button on top, then topic chips ("All", each topic, "Unassigned") and the
 * chosen topic's channels as a grid. Selecting a channel opens its videos.
 */
export function InboxScreen() {
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return <StatusView status="loading" message="Loading your subscriptions…" />;
  }

  if (inbox.subscriptionsState.status === 'failed') {
    return (
      <StatusView
        status="failed"
        errorMessage={inbox.subscriptionsState.errorMessage}
        onRetry={inbox.refreshSubscriptions}
      />
    );
  }

  return <ChannelGrid />;
}

function ChannelGrid() {
  const { library, subscribedChannels, sortErrorMessage } = useChannelInbox();
  const [requestedFilter, setRequestedFilter] = useState<ChannelFilter>(ALL_CHANNELS_FILTER);
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewTopicDialogVisible, setIsNewTopicDialogVisible] = useState(false);
  const [gridHeight, setGridHeight] = useState<number>();

  const hasUnassignedChannels = useMemo(
    () => getUnassignedChannels(library, subscribedChannels).length > 0,
    [library, subscribedChannels],
  );
  const channelFilter = resolveChannelFilter(library, requestedFilter, hasUnassignedChannels);
  const visibleChannels = useMemo(() => {
    const { pinnedChannels, otherChannels } = getChannelsForFilter(
      library,
      subscribedChannels,
      channelFilter,
    );
    return filterChannelsByName([...pinnedChannels, ...otherChannels], searchQuery);
  }, [channelFilter, library, searchQuery, subscribedChannels]);

  const openChannel = useCallback(
    (channelId: string) => router.push({ pathname: '/channels/[channelId]', params: { channelId } }),
    [],
  );

  const chipFilters: { key: string; label: string; filter: ChannelFilter }[] = [
    { key: 'all', label: 'All', filter: ALL_CHANNELS_FILTER },
    ...library.folders.map((folder) => ({
      key: folder.id,
      label: folder.name,
      filter: { kind: 'folder', folderId: folder.id } as const,
    })),
    ...(hasUnassignedChannels && library.folders.length > 0
      ? [
          {
            key: 'unassigned',
            label: 'Unassigned',
            filter: { kind: 'unassigned' } as const,
          },
        ]
      : []),
  ];

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Home
        </Text>
        <Text style={styles.subtitle}>{describeChannelCount(visibleChannels.length)}</Text>
      </View>

      <TvFocusRow style={styles.toolbar}>
        <TvTextField
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search channels"
          accessibilityLabel="Search channels"
          iconName="magnify"
          style={styles.searchField}
        />
        <TvSortPicker />
        <TvButton
          label="New topic"
          iconName="folder-plus-outline"
          onPress={() => setIsNewTopicDialogVisible(true)}
        />
      </TvFocusRow>
      {sortErrorMessage ? <Text style={styles.sortError}>{sortErrorMessage}</Text> : null}

      <TvFocusRow>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipRow}
          contentContainerStyle={styles.chipRowContent}
        >
          {chipFilters.map((chip) => (
            <TvChip
              key={chip.key}
              label={chip.label}
              isSelected={isSameChannelFilter(channelFilter, chip.filter)}
              onSelect={() => setRequestedFilter(chip.filter)}
            />
          ))}
        </ScrollView>
      </TvFocusRow>

      {/*
        The grid is one focus block, like the rows above it (see TvFocusRow): coming down from the
        chips lands on the channel last focused, or the first one, and right on the last column
        stays put instead of jumping up to the chips. Blocks that span the screen's width also keep
        the remote's up and down on the next block: Android ranks a wide block by its middle, so a
        lone row of cards would otherwise beat the chip row from a button at the toolbar's end.
      */}
      <TVFocusGuideView
        style={styles.grid}
        onLayout={(event) => setGridHeight(event.nativeEvent.layout.height)}
        autoFocus
        trapFocusRight
      >
        {gridHeight === undefined ? null : (
          <FlatList
            // A new key per column count is required by FlatList; the count never changes here.
            key={CHANNEL_GRID_COLUMNS}
            data={visibleChannels}
            keyExtractor={(channel) => channel.channelId}
            numColumns={CHANNEL_GRID_COLUMNS}
            renderItem={({ item }) => (
              // The focused row scrolls to the middle natively, in one smooth move: each card is a
              // snap target, and the list snaps to the focused one ("item" alignment, TV only).
              // Scrolling from JS on focus came a few frames late, after Android had already
              // nudged the grid, so every row change moved the grid twice.
              <View scrollSnapAlign="center">
                <TvChannelCard channel={item} onPress={openChannel} />
              </View>
            )}
            snapToAlignment="item"
            removeClippedSubviews={false}
            initialNumToRender={3}
            maxToRenderPerBatch={2}
            windowSize={3}
            style={{ height: gridHeight }}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.gridContent}
            ListEmptyComponent={
              <Text style={styles.emptyMessage}>
                {searchQuery.trim() ? 'No channel matches your search.' : 'No channels here.'}
              </Text>
            }
          />
        )}
      </TVFocusGuideView>

      <TvNewTopicDialog
        isVisible={isNewTopicDialogVisible}
        onClose={() => setIsNewTopicDialogVisible(false)}
        onCreated={(folderId) => setRequestedFilter({ kind: 'folder', folderId })}
      />
    </View>
  );
}

/** Falls back to "All" when the chosen topic was deleted or nothing is left unassigned. */
function resolveChannelFilter(
  library: FolderLibrary,
  requestedFilter: ChannelFilter,
  hasUnassignedChannels: boolean,
): ChannelFilter {
  if (requestedFilter.kind === 'folder' && !findFolder(library, requestedFilter.folderId)) {
    return ALL_CHANNELS_FILTER;
  }

  if (requestedFilter.kind === 'unassigned' && !hasUnassignedChannels) {
    return ALL_CHANNELS_FILTER;
  }

  return requestedFilter;
}

function describeChannelCount(channelCount: number): string {
  return channelCount === 1 ? '1 channel' : `${channelCount} channels`;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: tvSpacing.screenVertical,
  },
  header: {
    gap: 2,
    paddingHorizontal: tvSpacing.large,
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
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
    marginTop: tvSpacing.medium,
    paddingHorizontal: tvSpacing.large,
  },
  sortError: {
    color: colors.warning,
    fontSize: tvFontSizes.body,
    marginTop: tvSpacing.small,
    paddingHorizontal: tvSpacing.large,
  },
  searchField: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  chipRow: {
    flexGrow: 0,
    flexShrink: 0,
    marginTop: tvSpacing.medium,
  },
  chipRowContent: {
    gap: tvSpacing.small,
    paddingHorizontal: tvSpacing.large,
    paddingVertical: tvSpacing.small,
  },
  // On TV, FlatList sits inside an unstyled focus guide, so flex can't size it: it grew to the
  // screen's full height and ran past the bottom edge, and the remote could focus rows the list
  // thought were visible. This box measures the space left and the grid gets it as a fixed height.
  grid: {
    flex: 1,
  },
  gridContent: {
    paddingHorizontal: tvSpacing.large,
    paddingTop: tvSpacing.small,
    paddingBottom: tvSpacing.screenVertical,
  },
  gridRow: {
    gap: tvSpacing.medium,
  },
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
