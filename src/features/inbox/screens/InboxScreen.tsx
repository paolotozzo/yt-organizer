import { FlashList } from '@shopify/flash-list';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SearchField } from '@/components/SearchField';
import { StatusView } from '@/components/StatusView';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import {
  findFolder,
  getFolderNamesOfChannel,
  type FolderLibrary,
} from '@/features/folders/folderLibrary';
import { getUnassignedChannels, type FolderContents } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import {
  ALL_CHANNELS_FILTER,
  getChannelsForFilter,
  type ChannelFilter,
} from '@/features/inbox/channelFilter';
import { filterChannelsByName } from '@/features/inbox/channelNameSearch';
import { ChannelRow } from '@/features/inbox/components/ChannelRow';
import { ChannelTopicsHint } from '@/features/inbox/components/ChannelTopicsHint';
import { ChannelTopicsHintBanner } from '@/features/inbox/components/ChannelTopicsHintDesktop';
import { FirstTopicGuide } from '@/features/inbox/components/FirstTopicGuide';
import { FolderActionsSheet } from '@/features/inbox/components/FolderActionsSheet';
import { InboxHeader } from '@/features/inbox/components/InboxHeader';
import { SelectionActionBar } from '@/features/inbox/components/SelectionActionBar';
import { SortPicker } from '@/features/inbox/components/SortPicker';
import { TopicMenuSheet } from '@/features/inbox/components/TopicMenuSheet';
import { TopicPills } from '@/features/inbox/components/TopicPills';
import { TopicsSheet } from '@/features/inbox/components/TopicsSheet';
import { describeChannelSubtitle } from '@/features/inbox/describeChannelSubtitle';
import { useOpenChannelId } from '@/features/inbox/openChannel';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { DESKTOP_PAGE_PADDING } from '@/features/layout/DesktopPageHeader';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { useChannelPressHandlers } from '@/features/inbox/useChannelPressHandlers';
import { useChannelSelection } from '@/features/inbox/useChannelSelection';
import {
  useChannelTopicsHint,
  type ChannelTopicsHintState,
} from '@/features/inbox/useChannelTopicsHint';
import { useGestureHint } from '@/features/inbox/useGestureHint';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

/** A row of the channel list; pinned channels only exist inside a folder. */
type ChannelListItem = {
  channel: SubscribedChannel;
  isPinned: boolean;
};

/** Leaves room so the last channel is not hidden behind the selection bar. */
const SELECTION_BAR_CLEARANCE = 120;

type InboxScreenProps = {
  /**
   * The tip on topics when the web app's desktop Channels shows it beside the list; the list
   * then leaves it out and only dismisses it once a channel is selected.
   */
  topicsHintBesideList?: ChannelTopicsHintState;
};

/**
 * The organized inbox: topic pills on top ("All" first, then each folder), and the chosen
 * topic's channels below. Long press channels to select them and move them to a folder.
 */
export function InboxScreen({ topicsHintBesideList }: InboxScreenProps) {
  const { t } = useTranslation();
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusView status="loading" message={t('inbox.loadingSubscriptions')} />
      </SafeAreaView>
    );
  }

  if (inbox.subscriptionsState.status === 'failed') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusView
          status="failed"
          errorMessage={inbox.subscriptionsState.errorMessage}
          onRetry={inbox.refreshSubscriptions}
        />
      </SafeAreaView>
    );
  }

  return <OrganizedInbox topicsHintBesideList={topicsHintBesideList} />;
}

function OrganizedInbox({ topicsHintBesideList }: InboxScreenProps) {
  const { t } = useTranslation();
  const { isDesktop } = useDesktopLayout();
  const {
    library,
    lockedFolders,
    subscribedChannels,
    sortOrder,
    latestUploadAtByChannelId,
    isRefreshing,
    subscriptionsProblem,
    refreshSubscriptions,
    removeChannelsFromFolder,
    setChannelPinned,
  } = useChannelInbox();
  const selection = useChannelSelection();
  const { selectedChannelIds, clearSelection } = selection;
  const [requestedFilter, setRequestedFilter] = useState<ChannelFilter>(ALL_CHANNELS_FILTER);
  const [searchQuery, setSearchQuery] = useState('');
  const [isTopicsSheetVisible, setIsTopicsSheetVisible] = useState(false);
  const [isTopicMenuVisible, setIsTopicMenuVisible] = useState(false);
  const topicsHintInList = useChannelTopicsHint();
  const { dismiss: dismissTopicsHint } = topicsHintBesideList ?? topicsHintInList;
  const [folderIdForActions, setFolderIdForActions] = useState<string | null>(null);
  const channelSelectionHint = useGestureHint('selectChannels');
  const { markGestureUsed: markChannelSelectionUsed } = channelSelectionHint;
  const now = useCurrentTime();
  const openChannelId = useOpenChannelId();

  const hasUnassignedChannels = useMemo(
    () => getUnassignedChannels(library, subscribedChannels).length > 0,
    [library, subscribedChannels],
  );
  const channelFilter = resolveChannelFilter(library, requestedFilter, hasUnassignedChannels);
  // The tapped pill lights up at once; the list below catches up right after, in the background.
  const listFilter = useDeferredValue(channelFilter);
  const selectedFolder =
    listFilter.kind === 'folder' ? findFolder(library, listFilter.folderId) : undefined;
  const visibleChannels = useMemo(
    () =>
      filterFolderContents(
        getChannelsForFilter(library, subscribedChannels, listFilter),
        searchQuery,
      ),
    [library, subscribedChannels, listFilter, searchQuery],
  );
  const channelListItems = useMemo(() => toChannelListItems(visibleChannels), [visibleChannels]);
  const newUploadsSummary = useMemo(
    () => describeNewUploads(subscribedChannels),
    // The language words the summary again when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subscribedChannels, t],
  );
  const isSearching = searchQuery.trim().length > 0;
  // Kept stable between renders, so the list redraws its rows only when one of these changes.
  const channelRowInputs = useMemo(
    // The language is in it so rows word their subtitles again when it changes.
    () => ({
      selectedChannelIds,
      openChannelId,
      sortOrder,
      latestUploadAtByChannelId,
      now,
      library,
      t,
    }),
    [selectedChannelIds, openChannelId, sortOrder, latestUploadAtByChannelId, now, library, t],
  );
  const hasSelection = selection.selectedCount > 0;

  useEffect(() => {
    if (hasSelection) {
      markChannelSelectionUsed();
      // Found the long press: the tip has done its job.
      dismissTopicsHint();
    }
  }, [hasSelection, markChannelSelectionUsed, dismissTopicsHint]);

  const isTopicsHintVisible = !topicsHintBesideList && topicsHintInList.isVisible;
  // It would wrap in the narrow column; the area beside the list explains selecting instead.
  const isSelectionHintVisible = !topicsHintBesideList && channelSelectionHint.isVisible;

  const selectFilter = useCallback(
    (filter: ChannelFilter) => {
      setRequestedFilter(filter);
      clearSelection();
    },
    [clearSelection],
  );

  const selectedChannelIdList = useMemo(() => [...selectedChannelIds], [selectedChannelIds]);

  function removeSelectionFromFolder(folderId: string) {
    removeChannelsFromFolder(selectedChannelIdList, folderId);
    clearSelection();
  }

  const toggleChannelPin = useCallback(
    (channelId: string, isPinned: boolean) => {
      if (selectedFolder) {
        setChannelPinned(selectedFolder.id, channelId, isPinned);
      }
    },
    [selectedFolder, setChannelPinned],
  );

  const { handleChannelPress, handleChannelLongPress } = useChannelPressHandlers(
    hasSelection,
    selection.toggleChannel,
  );

  function renderChannelRow({ item: { channel, isPinned } }: { item: ChannelListItem }) {
    return (
      <ChannelRow
        channel={channel}
        isSelected={selectedChannelIds.has(channel.channelId)}
        isOpen={channel.channelId === openChannelId}
        onPress={handleChannelPress}
        onLongPress={handleChannelLongPress}
        isPinned={isPinned}
        onTogglePin={selectedFolder ? toggleChannelPin : undefined}
        subtitle={describeChannelSubtitle({
          sortOrder,
          latestUploadAt: latestUploadAtByChannelId.get(channel.channelId),
          folderName:
            listFilter.kind === 'all'
              ? describeTopicsOfChannel(library, channel.channelId)
              : undefined,
          now,
        })}
      />
    );
  }

  return (
    <SafeAreaView
      style={[styles.screen, isDesktop && styles.desktopScreen]}
      edges={['top', 'left', 'right']}
    >
      {/* Fixed above the list, so the topics stay in reach while scrolling a long list. */}
      <View style={styles.top}>
        <View style={styles.headerContainer}>
          <InboxHeader summary={newUploadsSummary} />
        </View>
        <SearchField
          query={searchQuery}
          onQueryChange={setSearchQuery}
          placeholder={t('inbox.searchChannels')}
          style={styles.searchField}
        />
        <TopicPills
          folders={library.folders}
          lockedFolders={lockedFolders}
          selectedFilter={channelFilter}
          hasUnassignedPill={hasUnassignedChannels && library.folders.length > 0}
          onSelect={selectFilter}
          onFolderLongPress={setFolderIdForActions}
          onCreateFolder={() => setIsTopicMenuVisible(true)}
        />
      </View>

      <FlashList
        data={channelListItems}
        keyExtractor={(item) => item.channel.channelId}
        renderItem={renderChannelRow}
        // Rows also depend on the selection, the sort order and the clock.
        extraData={channelRowInputs}
        contentContainerStyle={{
          ...styles.listContent,
          paddingBottom: SELECTION_BAR_CLEARANCE,
        }}
        // Taps on a channel still work while the search keyboard is open.
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refreshSubscriptions}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
        ListHeaderComponent={
          <>
            {library.folders.length === 0 && subscribedChannels.length > 0 ? (
              <View style={styles.firstTopicGuide}>
                <FirstTopicGuide />
              </View>
            ) : null}
            {isTopicsHintVisible ? (
              <View style={styles.firstTopicGuide}>
                {isDesktop ? (
                  <ChannelTopicsHintBanner onDismiss={dismissTopicsHint} />
                ) : (
                  <ChannelTopicsHint onDismiss={dismissTopicsHint} />
                )}
              </View>
            ) : null}
            <RefreshProblemText
              problem={subscriptionsProblem}
              listedThings="channels"
              style={styles.refreshProblem}
            />
            <View style={styles.listToolbar}>
              <SortPicker />
              <Text style={styles.channelCount}>
                {describeChannelCount(channelListItems.length, isSelectionHintVisible, isDesktop)}
              </Text>
            </View>
          </>
        }
        ListEmptyComponent={
          <Text style={styles.emptyHint}>
            {describeEmptyChannelList(listFilter, isSearching)}
          </Text>
        }
      />

      {hasSelection ? (
        // The tab bar below already keeps clear of Android's navigation buttons.
        <View style={[styles.actionBarContainer, isDesktop && styles.desktopActionBarContainer]}>
          <SelectionActionBar
            selectedCount={selection.selectedCount}
            onEditTopics={() => setIsTopicsSheetVisible(true)}
            onRemoveFromFolder={
              selectedFolder ? () => removeSelectionFromFolder(selectedFolder.id) : undefined
            }
            onClear={clearSelection}
          />
        </View>
      ) : null}

      <TopicsSheet
        isVisible={isTopicsSheetVisible}
        channelIds={selectedChannelIdList}
        onApplied={clearSelection}
        onClose={() => setIsTopicsSheetVisible(false)}
      />
      <FolderActionsSheet
        folder={folderIdForActions ? (findFolder(library, folderIdForActions) ?? null) : null}
        onClose={() => setFolderIdForActions(null)}
        onDeleted={() => selectFilter(ALL_CHANNELS_FILTER)}
      />
      <TopicMenuSheet isVisible={isTopicMenuVisible} onClose={() => setIsTopicMenuVisible(false)} />
    </SafeAreaView>
  );
}

/** Falls back to "All" when the chosen folder was deleted or nothing is left unassigned. */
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

function filterFolderContents(contents: FolderContents, searchQuery: string): FolderContents {
  return {
    pinnedChannels: filterChannelsByName(contents.pinnedChannels, searchQuery),
    otherChannels: filterChannelsByName(contents.otherChannels, searchQuery),
  };
}

function toChannelListItems({ pinnedChannels, otherChannels }: FolderContents): ChannelListItem[] {
  return [
    ...pinnedChannels.map((channel) => ({ channel, isPinned: true })),
    ...otherChannels.map((channel) => ({ channel, isPinned: false })),
  ];
}

function describeNewUploads(subscribedChannels: readonly SubscribedChannel[]): string {
  const channelsWithNewUploads = subscribedChannels.filter(
    (channel) => channel.newItemCount > 0,
  ).length;

  return channelsWithNewUploads === 0
    ? i18n.t('inbox.allCaughtUp')
    : i18n.t('inbox.channelsWithNewUploads', { count: channelsWithNewUploads });
}

/** "Tech, Health" for a channel in two topics, or undefined when it is in none. */
function describeTopicsOfChannel(library: FolderLibrary, channelId: string): string | undefined {
  const folderNames = getFolderNamesOfChannel(library, channelId);
  return folderNames.length > 0 ? folderNames.join(', ') : undefined;
}

function describeChannelCount(
  channelCount: number,
  isSelectionHintVisible: boolean,
  isDesktop: boolean,
): string {
  if (!isSelectionHintVisible) {
    return i18n.t('common.channelCount', { count: channelCount });
  }

  return isDesktop
    ? i18n.t('inbox.channelCountWithMouseHint', { count: channelCount })
    : i18n.t('inbox.channelCountWithHint', { count: channelCount });
}

function describeEmptyChannelList(channelFilter: ChannelFilter, isSearching: boolean): string {
  if (isSearching) {
    return i18n.t('inbox.empty.search');
  }

  switch (channelFilter.kind) {
    case 'all':
      return i18n.t('inbox.empty.all');
    case 'unassigned':
      return i18n.t('inbox.empty.unassigned');
    case 'folder':
      return i18n.t('inbox.empty.topic');
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // With the content's own side padding, the title sits where every desktop screen has it.
  desktopScreen: {
    paddingTop: DESKTOP_PAGE_PADDING,
    paddingLeft: DESKTOP_PAGE_PADDING - spacing.medium,
  },
  top: {
    paddingBottom: spacing.small,
  },
  headerContainer: {
    paddingHorizontal: spacing.medium,
  },
  searchField: {
    marginHorizontal: spacing.medium,
    marginBottom: spacing.medium,
  },
  listContent: {
    // With the rows' own small padding, avatars line up with the header and the pills.
    paddingHorizontal: spacing.small,
  },
  firstTopicGuide: {
    paddingHorizontal: spacing.small,
    paddingBottom: spacing.medium,
  },
  refreshProblem: {
    paddingHorizontal: spacing.small,
    paddingTop: 0,
  },
  listToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.small,
    paddingHorizontal: spacing.small,
    paddingBottom: spacing.small,
  },
  channelCount: {
    flexShrink: 1,
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'right',
  },
  emptyHint: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: spacing.small,
    paddingVertical: spacing.small,
  },
  actionBarContainer: {
    position: 'absolute',
    left: spacing.medium,
    right: spacing.medium,
    bottom: spacing.medium,
  },
  desktopActionBarContainer: {
    left: DESKTOP_PAGE_PADDING,
  },
});
