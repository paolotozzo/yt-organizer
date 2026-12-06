import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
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
import { TvChannelPlaylistGrid } from '@/features/playlists/components/tv/TvChannelPlaylistGrid';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { TvPagedVideoGrid } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { useChannelVideos } from '@/features/videos/useChannelVideos';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

const AVATAR_SIZE = 56;

/**
 * A channel on Google TV: its name and topics, tabs for its longer videos, its Shorts and its
 * playlists, then the selected tab as a grid. The header stays put above the grid, so the tabs
 * keep the focus while the grid below them changes.
 */
export function ChannelScreen() {
  const { channelId } = useLocalSearchParams<{ channelId: string }>();
  const { session, getAccessToken } = useAuth();
  const { subscribedChannels, library } = useChannelInbox();
  const channel = subscribedChannels.find((candidate) => candidate.channelId === channelId);
  const title = channel?.title ?? 'Channel';
  const thumbnailUrl = channel?.thumbnailUrl ?? null;
  const topicNames = getFolderNamesOfChannel(library, channelId);

  const { selectedTab, openedTabs, selectTab } = useChannelTabSelection();
  // The Videos and Shorts tabs split the same uploads, so loading more serves both.
  const uploads = useChannelVideos(session?.user.id ?? '', channelId, getAccessToken);
  const videoChannel = useMemo(
    () => ({ channelId, title, thumbnailUrl }),
    [channelId, thumbnailUrl, title],
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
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
        </TvFocusRow>
      </View>

      {UPLOADS_TAB_KEYS.filter((tabKey) => openedTabs.has(tabKey)).map((tabKey) => (
        <TabPage key={tabKey} isSelected={selectedTab === tabKey}>
          <TvChannelUploadsGrid
            uploads={uploads}
            tabKey={tabKey}
            isActive={selectedTab === tabKey}
            videoChannel={videoChannel}
          />
        </TabPage>
      ))}
      {openedTabs.has('playlists') ? (
        <TabPage isSelected={selectedTab === 'playlists'}>
          <TvChannelPlaylistGrid channelId={channelId} />
        </TabPage>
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
};

/** The Videos or Shorts tab: that part of the channel's uploads, newest first. */
function TvChannelUploadsGrid({
  uploads,
  tabKey,
  isActive,
  videoChannel,
}: TvChannelUploadsGridProps) {
  const { videos, emptyMessage } = useChannelUploadsTab(uploads, tabKey, isActive);
  const getVideoChannel = useCallback(() => videoChannel, [videoChannel]);

  return (
    <TvPagedVideoGrid
      pagedVideos={videos}
      getVideoChannel={getVideoChannel}
      emptyMessage={emptyMessage}
      focusesFirstVideo={tabKey === INITIAL_TAB}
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
    paddingHorizontal: tvSpacing.screenHorizontal,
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
