import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  useTVEventHandler,
  useWindowDimensions,
  View,
  type TVRemoteEvent,
} from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvFocusGuide, type TvFocusableView } from '@/components/tv/TvFocusGuide';
import { TvLoadingMessage } from '@/components/tv/TvLoadingMessage';
import { useAuth } from '@/features/auth/AuthProvider';
import { TvChannelView } from '@/features/channels/components/tv/TvChannelView';
import {
  findFolder,
  getFolderIdsOfChannel,
  type FolderLibrary,
} from '@/features/folders/folderLibrary';
import { getUnassignedChannels } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import {
  getChannelsOfTopics,
  getLatestUploadsChannelIds,
  NO_CHANNEL_BROWSER_FILTER,
  resolveTopicKeys,
  UNASSIGNED_TOPIC_KEY,
  type ChannelBrowserFilter,
} from '@/features/inbox/channelBrowser/channelBrowserFilter';
import {
  useLatestUploads,
  type TvLatestUploads,
} from '@/features/inbox/channelBrowser/useChannelBrowserVideos';
import { filterChannelsByName } from '@/features/inbox/channelNameSearch';
import {
  TV_CHANNEL_LIST_WIDTH,
  TvChannelBrowserList,
} from '@/features/inbox/components/tv/TvChannelBrowserList';
import {
  TvChannelSearchDialog,
  type TvTopicChoice,
} from '@/features/inbox/components/tv/TvChannelSearchDialog';
import { TvLatestUploadsPanel } from '@/features/inbox/components/tv/TvLatestUploadsPanel';
import { TvNewTopicDialog } from '@/features/inbox/components/tv/TvNewTopicDialog';
import { TvSortPicker } from '@/features/inbox/components/tv/TvSortPicker';
import { useTvScreenBackHandler } from '@/features/navigation/tvMainTabsFocus';
import { TV_FOLDED_MENU_WIDTH } from '@/features/navigation/tvSideMenuSizes';
import { useWatchQueue } from '@/features/player/WatchQueueProvider';
import { SHORTS_CHECK_MESSAGE } from '@/features/shorts/useShortsFilter';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import {
  describeCheckProgress,
  describeUncheckedChannels,
} from '@/features/topics/feedCheckMessages';
import { colors } from '@/theme/colors';
import { tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useOnScreenReturn } from '@/utils/useOnScreenReturn';
import { useSettledValue } from '@/utils/useSettledValue';
import { useStableCallback } from '@/utils/useStableCallback';

/**
 * How long the focus rests on a channel, or the list changes, before its videos load. Moving
 * down the list with the remote passes channels faster than this, so they are never loaded.
 */
const PREVIEW_REST_MILLISECONDS = 350;

/** Room beside the page's grid for a focused video's zoom (see TvGrid). */
const PANE_PADDING_HORIZONTAL = tvSpacing.medium;

const SLIDE_MILLISECONDS = 200;

/**
 * Channels on Google TV: a channel list beside the side menu, and the selected row's page beside
 * the list (see MainTabsLayout.tv.tsx for the menu):
 *
 *   menu | channels (Search, Latest uploads, then each channel) | the selected row's page
 *
 * The page is a channel's full page (Videos, Shorts, Playlists), or Latest uploads laid out the
 * same way. It always has the width of the whole screen beside the folded menu, so beside the
 * list its right side runs off the screen. Focus going into the page slides the page left over
 * the list, and focus coming back to the list slides the list back in.
 *
 * - Up and down move within the list or the page and stop at their ends. Left from the list
 *   reaches the menu; left from the page's first column returns to the list.
 * - Entering the list lands on the selected row (Latest uploads the first time); entering the
 *   page, by right or OK on a row, lands on its first video. Up from the first row reaches
 *   Search, which opens a dialog to pick topics and keywords.
 * - The page follows the focused row once the focus rests on it, so passing rows loads nothing.
 * - Back steps out: from the page to its row in the list, then to the menu, then out of the app.
 */
export function ChannelBrowserScreen() {
  const inbox = useChannelInbox();
  useOnScreenReturn(inbox.recheckStaleSubscriptions);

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

  return <ChannelBrowser />;
}

/** Which row of which list has the focus; null for Latest uploads. */
type RowFocus = { listKey: string; channelId: string | null };

function ChannelBrowser() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const { library, subscribedChannels, sortErrorMessage } = useChannelInbox();
  const { playVideo } = useWatchQueue();
  const now = useCurrentTime();
  const { width: windowWidth } = useWindowDimensions();
  const paneWidth = windowWidth - TV_FOLDED_MENU_WIDTH;

  const [requestedFilter, setRequestedFilter] =
    useState<ChannelBrowserFilter>(NO_CHANNEL_BROWSER_FILTER);
  const [isSearchDialogVisible, setIsSearchDialogVisible] = useState(false);
  const [isNewTopicDialogVisible, setIsNewTopicDialogVisible] = useState(false);
  const [rowFocus, setRowFocus] = useState<RowFocus>();
  const [isListSlidOut, setIsListSlidOut] = useState(false);
  const [slideOffset] = useState(() => new Animated.Value(0));
  const [firstVideoView, setFirstVideoView] = useState<TvFocusableView | null>(null);
  const [channelsAreaView, setChannelsAreaView] = useState<TvFocusableView | null>(null);
  const paneAreaRef = useRef<TvFocusableView>(null);
  const isPaneFocusedRef = useRef(false);
  const isListFocusedRef = useRef(false);
  /** OK was pressed on a row before its page showed: the page takes the focus when it does. */
  const isPaneFocusPendingRef = useRef(false);

  // What the list shows: the chosen topics' channels, matching the keywords.
  const channelsById = useMemo(
    () => new Map(subscribedChannels.map((channel) => [channel.channelId, channel])),
    [subscribedChannels],
  );
  const hasUnassignedChannels = useMemo(
    () => getUnassignedChannels(library, subscribedChannels).length > 0,
    [library, subscribedChannels],
  );
  const topicKeys = useMemo(
    () => resolveTopicKeys(library, requestedFilter.topicKeys, hasUnassignedChannels),
    [hasUnassignedChannels, library, requestedFilter.topicKeys],
  );
  const appliedFilter = useMemo(
    () => ({ topicKeys, query: requestedFilter.query }),
    [requestedFilter.query, topicKeys],
  );
  const topicChannels = useMemo(
    () => getChannelsOfTopics(library, subscribedChannels, topicKeys),
    [library, subscribedChannels, topicKeys],
  );
  const query = requestedFilter.query;
  const isSearchingByName = query !== '';
  const listedChannels = useMemo(
    () => filterChannelsByName(topicChannels, query),
    [query, topicChannels],
  );
  const listKey = `${topicKeys.join(',')}|${query}`;
  const topicsName = describeTopics(library, topicKeys);

  // Whose page shows: the focused row's, once the focus rests on it.
  const defaultChannelId = isSearchingByName ? (listedChannels[0]?.channelId ?? null) : null;
  const focusedChannelId = rowFocus?.listKey === listKey ? rowFocus.channelId : defaultChannelId;
  const { settledValue: previewChannelId, settleNow: showFocusedRowNow } = useSettledValue(
    focusedChannelId,
    PREVIEW_REST_MILLISECONDS,
  );
  const focusedChannel = focusedChannelId ? (channelsById.get(focusedChannelId) ?? null) : null;
  const isPreviewCurrent = previewChannelId === focusedChannelId;

  // The listed topics' merged feed, read once the list rests on them.
  const latestUploadsChannelIds = useMemo(
    () => getLatestUploadsChannelIds(library, subscribedChannels, topicKeys),
    [library, subscribedChannels, topicKeys],
  );
  const { settledValue: settledLatestUploadsChannelIds } = useSettledValue(
    latestUploadsChannelIds,
    PREVIEW_REST_MILLISECONDS,
  );
  const latestUploads = useLatestUploads(userId, settledLatestUploadsChannelIds, channelsById, now);
  const isLatestUploadsCurrent = settledLatestUploadsChannelIds === latestUploadsChannelIds;
  const latestUploadsPanel = describeLatestUploadsPanel(
    latestUploads,
    isLatestUploadsCurrent,
    latestUploadsChannelIds.length,
  );

  const topicChoices = useMemo(
    () => buildTopicChoices(library, subscribedChannels, hasUnassignedChannels),
    [hasUnassignedChannels, library, subscribedChannels],
  );

  /**
   * The page can take the focus before its first video shows: a channel's page as soon as it
   * shows (on its tabs while its videos load), Latest uploads once it turns out to have none.
   */
  const canFocusPaneWithoutVideo = focusedChannel
    ? isPreviewCurrent
    : latestUploadsPanel.isSettledWithoutVideos;

  /** Moves the focus into the page: its first video, or its controls when there are none yet. */
  const focusPaneIfShown = (): boolean => {
    if (firstVideoView) {
      firstVideoView.requestTVFocus?.();
      return true;
    }

    if (canFocusPaneWithoutVideo) {
      paneAreaRef.current?.requestTVFocus?.();
      return true;
    }

    return false;
  };

  const focusRow = useCallback(
    (channelId: string | null) => {
      setRowFocus({ listKey, channelId });
      isPaneFocusPendingRef.current = false;
    },
    [listKey],
  );

  /** OK on a row: its page shows at once, and the focus moves into it when it does. */
  const enterRowPage = useStableCallback((channelId: string | null) => {
    const isAlreadyShown = channelId === focusedChannelId && isPreviewCurrent;
    setRowFocus({ listKey, channelId });
    showFocusedRowNow();
    isPaneFocusPendingRef.current = !(isAlreadyShown && focusPaneIfShown());
  });

  // The page OK asked for has shown: the focus moves into it.
  useEffect(() => {
    if (!isPaneFocusPendingRef.current) {
      return;
    }

    if (firstVideoView) {
      firstVideoView.requestTVFocus?.();
      isPaneFocusPendingRef.current = false;
    } else if (canFocusPaneWithoutVideo) {
      paneAreaRef.current?.requestTVFocus?.();
      isPaneFocusPendingRef.current = false;
    }
  }, [canFocusPaneWithoutVideo, firstVideoView]);

  // Right in the list goes into the page, like OK. Android moves the focus there itself once the
  // page has something to focus; before that (the focus hasn't rested on the row long enough for
  // its page to show) nothing on the right takes the focus, so the press enters the row's page.
  useTVEventHandler(
    useStableCallback((event: TVRemoteEvent) => {
      const isListInCharge =
        isListFocusedRef.current && !isSearchDialogVisible && !isNewTopicDialogVisible;
      const canAndroidMoveIntoPane = firstVideoView !== null || canFocusPaneWithoutVideo;

      if (event.eventType === 'right' && isListInCharge && !canAndroidMoveIntoPane) {
        enterRowPage(focusedChannelId);
      }
    }),
  );

  // The page slides over the list while the focus is in it, natively, so the JS thread is free.
  useEffect(() => {
    Animated.timing(slideOffset, {
      toValue: isListSlidOut ? -TV_CHANNEL_LIST_WIDTH : 0,
      duration: SLIDE_MILLISECONDS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isListSlidOut, slideOffset]);

  useTvScreenBackHandler(
    useCallback(() => {
      if (!isPaneFocusedRef.current) {
        return false;
      }

      // From the page back to its row in the list, which slides back in.
      channelsAreaView?.requestTVFocus?.();
      return true;
    }, [channelsAreaView]),
  );

  const openSearchDialog = useCallback(() => setIsSearchDialogVisible(true), []);
  const slideListIn = () => setIsListSlidOut(false);

  /** The dialog's filter applies; the focus stays on Search, above the new list. */
  function applyFilter(filter: ChannelBrowserFilter) {
    setRequestedFilter(filter);
    setIsSearchDialogVisible(false);
  }

  function openNewTopicDialog() {
    setIsSearchDialogVisible(false);
    setIsNewTopicDialogVisible(true);
  }

  return (
    <View style={styles.screen}>
      <Animated.View
        style={[
          styles.slider,
          { width: TV_CHANNEL_LIST_WIDTH + paneWidth, transform: [{ translateX: slideOffset }] },
        ]}
      >
        <TvChannelBrowserList
          listKey={listKey}
          title={describeListTitle(topicsName, query)}
          subtitle={describeListSubtitle(listedChannels.length, topicsName, isSearchingByName)}
          notice={sortErrorMessage}
          onSearch={openSearchDialog}
          latestUploadsRow={
            isSearchingByName
              ? null
              : {
                  label: describeLatestUploadsTitle(topicsName),
                  newThisWeekCount: isLatestUploadsCurrent ? latestUploads.newThisWeekCount : 0,
                }
          }
          channels={listedChannels}
          selectedChannelId={focusedChannelId}
          onFocusRow={focusRow}
          onPressRow={enterRowPage}
          emptyMessage={isSearchingByName ? 'No channel matches your search.' : 'No channels here.'}
          onFocusEnter={() => {
            isListFocusedRef.current = true;
            slideListIn();
          }}
          onFocusLeave={() => {
            isListFocusedRef.current = false;
          }}
          areaRef={setChannelsAreaView}
        />

        <TvFocusGuide
          onFocusEnter={() => {
            isPaneFocusedRef.current = true;
            setIsListSlidOut(true);
            showFocusedRowNow();
          }}
          onFocusLeave={() => {
            isPaneFocusedRef.current = false;
          }}
          style={{ width: paneWidth }}
        >
          {focusedChannel ? (
            isPreviewCurrent ? (
              <TvChannelPane
                key={focusedChannel.channelId}
                channelId={focusedChannel.channelId}
                firstVideoView={firstVideoView}
                onFirstVideoView={setFirstVideoView}
                areaRef={paneAreaRef}
              />
            ) : (
              <TvLoadingMessage
                message={`Loading ${focusedChannel.title}…`}
                horizontalPadding={PANE_PADDING_HORIZONTAL}
              />
            )
          ) : isSearchingByName ? null : (
            <TvLatestUploadsPanel
              gridKey={listKey}
              title={describeLatestUploadsTitle(topicsName)}
              subtitle={latestUploadsPanel.subtitle}
              videos={latestUploadsPanel.videos}
              statusMessage={latestUploadsPanel.statusMessage}
              now={now}
              onPlay={playVideo}
              onFirstVideoView={setFirstVideoView}
              firstVideoView={firstVideoView}
              horizontalPadding={PANE_PADDING_HORIZONTAL}
              areaRef={paneAreaRef}
            />
          )}
        </TvFocusGuide>
      </Animated.View>

      {isSearchDialogVisible ? (
        <TvChannelSearchDialog
          topicChoices={topicChoices}
          appliedFilter={appliedFilter}
          onApply={applyFilter}
          onNewTopic={openNewTopicDialog}
          onClose={() => setIsSearchDialogVisible(false)}
        />
      ) : null}
      <TvNewTopicDialog
        isVisible={isNewTopicDialogVisible}
        onClose={() => setIsNewTopicDialogVisible(false)}
        onCreated={(folderId) => setRequestedFilter({ topicKeys: [folderId], query: '' })}
      />
    </View>
  );
}

type TvChannelPaneProps = {
  channelId: string;
  firstVideoView: TvFocusableView | null;
  onFirstVideoView: (view: TvFocusableView | null) => void;
  areaRef: React.Ref<TvFocusableView>;
};

/**
 * A channel's full page beside the list, one focus area entered on its first video (on its tabs
 * while there is none). It never takes the focus itself: it shows while the focus is on its row.
 * The sort order sits at the end of its tabs, where it shows even with the list beside it.
 */
function TvChannelPane({
  channelId,
  firstVideoView,
  onFirstVideoView,
  areaRef,
}: TvChannelPaneProps) {
  const destinations = useMemo(() => (firstVideoView ? [firstVideoView] : []), [firstVideoView]);

  return (
    <TvFocusGuide ref={areaRef} destinations={destinations} autoFocus style={styles.channelPane}>
      <TvChannelView
        channelId={channelId}
        horizontalPadding={PANE_PADDING_HORIZONTAL}
        takesFocusWhenLoaded={false}
        onFirstVideoView={onFirstVideoView}
        tabsRowAccessory={<TvSortPicker />}
      />
    </TvFocusGuide>
  );
}

type LatestUploadsPanelContent = {
  videos: TvLatestUploads['videos'] | null;
  statusMessage: string;
  subtitle: string;
  /** Loaded with nothing to watch: the focus can't wait for a first video. */
  isSettledWithoutVideos: boolean;
};

/** What Latest uploads shows: its videos, or why there are none yet. */
function describeLatestUploadsPanel(
  latestUploads: TvLatestUploads,
  isLatestUploadsCurrent: boolean,
  channelCount: number,
): LatestUploadsPanelContent {
  const subtitle = describeLatestUploadsSubtitle(
    channelCount,
    isLatestUploadsCurrent ? latestUploads.newThisWeekCount : 0,
    latestUploads,
  );

  if (!isLatestUploadsCurrent || !latestUploads.hasReadCache) {
    return {
      videos: null,
      statusMessage: 'Loading videos…',
      subtitle,
      isSettledWithoutVideos: false,
    };
  }

  const isStillLoading = latestUploads.checkProgress !== null || latestUploads.isCheckingLengths;
  return {
    videos: latestUploads.videos,
    statusMessage:
      channelCount === 0
        ? 'No channels to gather uploads from. Add channels to your topics on your phone.'
        : isStillLoading
          ? 'Checking your channels for new uploads…'
          : 'No recent uploads here.',
    subtitle,
    isSettledWithoutVideos: latestUploads.videos.length === 0 && !isStillLoading,
  };
}

/** Each topic, then "Unassigned" when some channels are in no topic. */
function buildTopicChoices(
  library: FolderLibrary,
  subscribedChannels: readonly SubscribedChannel[],
  hasUnassignedChannels: boolean,
): TvTopicChoice[] {
  const folderIdsWithNewUploads = new Set<string>();
  let hasUnassignedNewUploads = false;

  for (const channel of subscribedChannels) {
    if (channel.newItemCount > 0) {
      const folderIds = getFolderIdsOfChannel(library, channel.channelId);
      folderIds.forEach((folderId) => folderIdsWithNewUploads.add(folderId));
      hasUnassignedNewUploads ||= folderIds.length === 0;
    }
  }

  return [
    ...library.folders.map((folder) => ({
      key: folder.id,
      label: folder.name,
      hasNewUploads: folderIdsWithNewUploads.has(folder.id),
    })),
    ...(hasUnassignedChannels && library.folders.length > 0
      ? [
          {
            key: UNASSIGNED_TOPIC_KEY,
            label: 'Unassigned',
            hasNewUploads: hasUnassignedNewUploads,
          },
        ]
      : []),
  ];
}

/** "Money", "Money, Tech", "3 topics"; null for every channel. */
function describeTopics(library: FolderLibrary, topicKeys: readonly string[]): string | null {
  const names = topicKeys.map((topicKey) =>
    topicKey === UNASSIGNED_TOPIC_KEY
      ? 'Unassigned'
      : (findFolder(library, topicKey)?.name ?? topicKey),
  );

  if (names.length === 0) {
    return null;
  }

  return names.length <= 2 ? names.join(', ') : `${names.length} topics`;
}

function describeListTitle(topicsName: string | null, query: string): string {
  if (query !== '') {
    return `Results for “${query}”`;
  }

  return topicsName ?? 'All channels';
}

/** "12 channels", "3 channels in Money" or "3 channels, all topics" for a search. */
function describeListSubtitle(
  channelCount: number,
  topicsName: string | null,
  isSearchingByName: boolean,
): string {
  const channels = channelCount === 1 ? '1 channel' : `${channelCount} channels`;

  if (!isSearchingByName) {
    return channels;
  }

  return topicsName ? `${channels} in ${topicsName}` : `${channels}, all topics`;
}

function describeLatestUploadsTitle(topicsName: string | null): string {
  return topicsName ? `Latest in ${topicsName}` : 'Latest uploads';
}

/** "From 6 channels · 4 new this week", with any channels not checked, or the check's progress. */
function describeLatestUploadsSubtitle(
  channelCount: number,
  newThisWeekCount: number,
  latestUploads: TvLatestUploads,
): string {
  if (latestUploads.checkProgress) {
    return describeCheckProgress(latestUploads.checkProgress);
  }

  if (latestUploads.isCheckingLengths) {
    return SHORTS_CHECK_MESSAGE;
  }

  const channels = channelCount === 1 ? 'From 1 channel' : `From ${channelCount} channels`;
  const newThisWeek = newThisWeekCount > 0 ? `${newThisWeekCount} new this week` : null;
  return [channels, newThisWeek, describeUncheckedChannels(latestUploads)]
    .filter((part) => part !== null)
    .join(' · ');
}

const styles = StyleSheet.create({
  /** Clips the page where it runs past the screen's right edge, beside the list. */
  screen: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  slider: {
    flex: 1,
    flexDirection: 'row',
  },
  channelPane: {
    flex: 1,
  },
});
