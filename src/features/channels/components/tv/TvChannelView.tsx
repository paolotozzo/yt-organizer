import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { TvButton } from '@/components/tv/TvButton';
import { TvChip } from '@/components/tv/TvChip';
import { TvFocusRow } from '@/components/tv/TvFocusRow';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  CHANNEL_TABS,
  useChannelTabSelection,
  useChannelUploadsTab,
  type ChannelTabKey,
  type ChannelUploadsTabKey,
} from '@/features/channels/channelTabs';
import { getFolderNamesOfChannel } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { TvChannelTopicsDialog } from '@/features/topics/components/tv/TvChannelTopicsDialog';
import { TvChannelPlaylistGrid } from '@/features/playlists/components/tv/TvChannelPlaylistGrid';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { TvPagedVideoGrid } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { useChannelVideos } from '@/features/videos/useChannelVideos';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

const AVATAR_SIZE = 56;

type TvChannelViewProps = {
  channelId: string;
  /**
   * Space beside the header and grids: the screen margin for a full screen page, less beside the
   * side menu, where four videos a row only just fit.
   */
  horizontalPadding?: number;
  /**
   * The first video takes the focus once it shows. Off where the view is a preview beside the
   * focused control, which keeps the focus.
   */
  takesFocusWhenLoaded?: boolean;
  /** Called with the Videos tab's first video while that tab shows, e.g. as a focus destination. */
  onFirstVideoView?: (view: TvFocusableView | null) => void;
};

/**
 * A channel on Google TV: its name and topics, tabs for its longer videos, its Shorts and its
 * playlists, a Topics button to change the channel's topics, then the selected tab as a grid. The header stays put above the grid, so the tabs
 * keep the focus while the grid below them changes.
 *
 * Shown as its own page (ChannelScreen) or beside the channel browser's list.
 */
export function TvChannelView({
  channelId,
  horizontalPadding = tvSpacing.screenHorizontal,
  takesFocusWhenLoaded = true,
  onFirstVideoView,
}: TvChannelViewProps) {
  const { getAccessToken } = useAuth();
  const { subscribedChannels, library } = useChannelInbox();
  const channel = subscribedChannels.find((candidate) => candidate.channelId === channelId);
  const title = channel?.title ?? 'Channel';
  const thumbnailUrl = channel?.thumbnailUrl ?? null;
  const topicNames = getFolderNamesOfChannel(library, channelId);
  const [isTopicsDialogVisible, setIsTopicsDialogVisible] = useState(false);

  const { selectedTab, openedTabs, selectTab } = useChannelTabSelection();
  // The Videos and Shorts tabs split the same uploads, so loading more serves both.
  const uploads = useChannelVideos(channelId, getAccessToken);
  const videoChannel = useMemo(
    () => ({ channelId, title, thumbnailUrl }),
    [channelId, thumbnailUrl, title],
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.identity}>
          <Avatar imageUrl={thumbnailUrl} name={title} size={AVATAR_SIZE} />
          <View style={styles.identityTexts}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {topicNames.length > 0 ? `In ${topicNames.join(', ')}` : 'No topic yet'}
            </Text>
          </View>
        </View>
        <TvFocusRow style={styles.tabs} accessibilityRole="tablist">
          {CHANNEL_TABS.map((tab) => (
            <TvChip
              key={tab.key}
              label={tab.label}
              isSelected={selectedTab === tab.key}
              onSelect={() => selectTab(tab.key)}
              // Opening a tab may cost quota, so passing over one with the remote doesn't.
              selectsOnFocus={false}
            />
          ))}
          <TvButton
            label="Topics"
            accessibilityLabel={`Topics for ${title}`}
            iconName="folder-multiple-outline"
            onPress={() => setIsTopicsDialogVisible(true)}
          />
        </TvFocusRow>
      </View>

      {UPLOADS_TAB_KEYS.filter((tabKey) => openedTabs.has(tabKey)).map((tabKey) => (
        <TabPage key={tabKey} isSelected={selectedTab === tabKey}>
          <TvChannelUploadsGrid
            uploads={uploads}
            tabKey={tabKey}
            isActive={selectedTab === tabKey}
            videoChannel={videoChannel}
            horizontalPadding={horizontalPadding}
            takesFocusWhenLoaded={takesFocusWhenLoaded && tabKey === INITIAL_TAB}
            onFirstVideoView={
              tabKey === INITIAL_TAB && selectedTab === INITIAL_TAB ? onFirstVideoView : undefined
            }
          />
        </TabPage>
      ))}
      {openedTabs.has('playlists') ? (
        <TabPage isSelected={selectedTab === 'playlists'}>
          <TvChannelPlaylistGrid channelId={channelId} horizontalPadding={horizontalPadding} />
        </TabPage>
      ) : null}

      {isTopicsDialogVisible ? (
        <TvChannelTopicsDialog
          channelId={channelId}
          channelTitle={title}
          onClose={() => setIsTopicsDialogVisible(false)}
        />
      ) : null}
    </View>
  );
}

const UPLOADS_TAB_KEYS: readonly ChannelUploadsTabKey[] = ['videos', 'shorts'];

/** The tab that opens with the page, whose first video takes the focus. */
const INITIAL_TAB: ChannelTabKey = 'videos';

/** Keeps an opened tab mounted, so switching back keeps its data and position. */
function TabPage({ isSelected, children }: { isSelected: boolean; children: ReactElement }) {
  return <View style={[styles.tabPage, !isSelected && styles.hiddenTabPage]}>{children}</View>;
}

type TvChannelUploadsGridProps = {
  uploads: PagedVideos<ChannelVideo>;
  tabKey: ChannelUploadsTabKey;
  isActive: boolean;
  videoChannel: VideoChannel;
  horizontalPadding: number;
  takesFocusWhenLoaded: boolean;
  onFirstVideoView?: (view: TvFocusableView | null) => void;
};

/** The Videos or Shorts tab: that part of the channel's uploads, newest first. */
function TvChannelUploadsGrid({
  uploads,
  tabKey,
  isActive,
  videoChannel,
  horizontalPadding,
  takesFocusWhenLoaded,
  onFirstVideoView,
}: TvChannelUploadsGridProps) {
  const { videos, emptyMessage } = useChannelUploadsTab(uploads, tabKey, isActive);
  const getVideoChannel = useCallback(() => videoChannel, [videoChannel]);

  return (
    <TvPagedVideoGrid
      pagedVideos={videos}
      getVideoChannel={getVideoChannel}
      emptyMessage={emptyMessage}
      focusesFirstVideo={takesFocusWhenLoaded}
      horizontalPadding={horizontalPadding}
      onFirstVideoView={onFirstVideoView}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    gap: tvSpacing.medium,
    paddingTop: tvSpacing.screenVertical,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
  },
  identityTexts: {
    flex: 1,
    gap: 2,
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
  tabs: {
    flexDirection: 'row',
    gap: tvSpacing.small,
  },
  tabPage: {
    flex: 1,
  },
  hiddenTabPage: {
    display: 'none',
  },
});
