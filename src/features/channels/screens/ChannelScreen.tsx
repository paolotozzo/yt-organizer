import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { TabBar, type Tab } from '@/components/TabBar';
import { useAuth } from '@/features/auth/AuthProvider';
import type { ChannelProfile } from '@/features/channels/channelProfile';
import { ChannelProfileHeader } from '@/features/channels/components/ChannelProfileHeader';
import { useChannelProfile } from '@/features/channels/useChannelProfile';
import { getFolderNamesOfChannel } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { TopicsSheet } from '@/features/inbox/components/TopicsSheet';
import { ChannelPlaylistList } from '@/features/playlists/components/ChannelPlaylistList';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { PagedVideoList } from '@/features/videos/components/PagedVideoList';
import { useChannelVideos } from '@/features/videos/useChannelVideos';
import { colors } from '@/theme/colors';

type ChannelTabKey = 'videos' | 'playlists';

const CHANNEL_TABS: readonly Tab<ChannelTabKey>[] = [
  { key: 'videos', label: 'Videos' },
  { key: 'playlists', label: 'Playlists' },
];

const INITIAL_OPENED_TABS: ReadonlySet<ChannelTabKey> = new Set(['videos']);

/**
 * A channel's page: its banner, details and description, then its uploads (newest first)
 * or its playlists. The folder button picks the channel's topics.
 */
export default function ChannelScreen() {
  const { channelId } = useLocalSearchParams<{ channelId: string }>();
  const { session, getAccessToken } = useAuth();
  const { subscribedChannels, library } = useChannelInbox();
  const channel = subscribedChannels.find((candidate) => candidate.channelId === channelId);
  const topicNames = getFolderNamesOfChannel(library, channelId);
  const channelIds = useMemo(() => [channelId], [channelId]);

  const profile = useChannelProfile(session?.user.id ?? '', channelId, getAccessToken);
  const displayedProfile =
    profile.state.status === 'loaded'
      ? profile.state.value
      : toProfileFromSubscription(channelId, channel);

  const [selectedTab, setSelectedTab] = useState<ChannelTabKey>('videos');
  const [openedTabs, setOpenedTabs] = useState<ReadonlySet<ChannelTabKey>>(INITIAL_OPENED_TABS);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [isTopicsSheetVisible, setIsTopicsSheetVisible] = useState(false);

  const selectTab = useCallback((tab: ChannelTabKey) => {
    setSelectedTab(tab);
    setOpenedTabs((currentTabs) =>
      currentTabs.has(tab) ? currentTabs : new Set([...currentTabs, tab]),
    );
  }, []);
  const toggleDescription = useCallback(
    () => setIsDescriptionExpanded((wasExpanded) => !wasExpanded),
    [],
  );

  const header = (
    <>
      <ChannelProfileHeader
        profile={displayedProfile}
        isDescriptionExpanded={isDescriptionExpanded}
        onToggleDescription={toggleDescription}
      />
      <TabBar tabs={CHANNEL_TABS} selectedKey={selectedTab} onSelect={selectTab} />
    </>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar
        title={displayedProfile.title}
        subtitle={topicNames.length > 0 ? `in ${topicNames.join(', ')}` : 'No topic yet'}
      >
        <IconButton
          iconName={topicNames.length > 0 ? 'folder-edit-outline' : 'folder-plus-outline'}
          color={colors.accent}
          accessibilityLabel="Choose topics"
          onPress={() => setIsTopicsSheetVisible(true)}
        />
      </ScreenTopBar>

      {/* A tab stays mounted once opened, so switching back keeps its data and scroll. */}
      <TabPage isSelected={selectedTab === 'videos'}>
        <ChannelVideoList
          channelId={channelId}
          title={displayedProfile.title}
          thumbnailUrl={channel?.thumbnailUrl ?? displayedProfile.avatarUrl}
          header={header}
        />
      </TabPage>
      {openedTabs.has('playlists') ? (
        <TabPage isSelected={selectedTab === 'playlists'}>
          <ChannelPlaylistList channelId={channelId} header={header} />
        </TabPage>
      ) : null}

      <TopicsSheet
        isVisible={isTopicsSheetVisible}
        channelIds={channelIds}
        title={`Topics for ${displayedProfile.title}`}
        onClose={() => setIsTopicsSheetVisible(false)}
      />
      <NavigationBarScrim />
    </SafeAreaView>
  );
}

function TabPage({ isSelected, children }: { isSelected: boolean; children: ReactElement }) {
  return <View style={[styles.tabPage, !isSelected && styles.hiddenTabPage]}>{children}</View>;
}

type ChannelVideoListProps = {
  channelId: string;
  title: string;
  thumbnailUrl: string | null;
  header: ReactElement;
};

/** The Videos tab: every upload, newest first. */
function ChannelVideoList({ channelId, title, thumbnailUrl, header }: ChannelVideoListProps) {
  const { session, getAccessToken } = useAuth();
  const videos = useChannelVideos(session?.user.id ?? '', channelId, getAccessToken);
  const videoChannel = useMemo(
    () => ({ channelId, title, thumbnailUrl }),
    [channelId, thumbnailUrl, title],
  );
  const getVideoChannel = useCallback(() => videoChannel, [videoChannel]);

  return (
    <PagedVideoList
      pagedVideos={videos}
      getVideoChannel={getVideoChannel}
      emptyMessage="This channel has no public videos yet."
      header={header}
    />
  );
}

/** What the header shows until the channel's details arrive: what the inbox already knows. */
function toProfileFromSubscription(
  channelId: string,
  channel: SubscribedChannel | undefined,
): ChannelProfile {
  return {
    channelId,
    title: channel?.title ?? 'Channel',
    handle: null,
    description: channel?.description ?? '',
    avatarUrl: channel?.thumbnailUrl ?? null,
    bannerUrl: null,
    subscriberCount: null,
    videoCount: null,
  };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  tabPage: {
    flex: 1,
  },
  hiddenTabPage: {
    display: 'none',
  },
});
