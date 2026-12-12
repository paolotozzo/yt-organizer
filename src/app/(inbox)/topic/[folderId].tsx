import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LabeledSwitch } from '@/components/LabeledSwitch';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { useAuth } from '@/features/auth/AuthProvider';
import { findFolder, type TopicFolder } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { isVideoWatched } from '@/features/player/watchProgress';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import { HideShortsToggle } from '@/features/shorts/components/HideShortsToggle';
import { SHORTS_CHECK_MESSAGE, useShortsFilter } from '@/features/shorts/useShortsFilter';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { ChannelFilterPills } from '@/features/topics/components/ChannelFilterPills';
import {
  describeCheckProgress,
  describeUncheckedChannels,
} from '@/features/topics/feedCheckMessages';
import { getTopicChannels } from '@/features/topics/topicChannels';
import {
  filterTopicFeed,
  mergeChannelVideos,
  type TopicVideo,
} from '@/features/topics/topicFeed';
import {
  useChannelFeedVideos,
  type ChannelFeedVideos,
} from '@/features/topics/useChannelFeedVideos';
import { PagedVideoList } from '@/features/videos/components/PagedVideoList';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { colors, spacing } from '@/theme/colors';
import { usePersistedBoolean } from '@/utils/usePersistedBoolean';

const HIDE_WATCHED_STORAGE_KEY = 'topicFeed:hideWatched';

/**
 * A topic's feed: the newest uploads of all its channels, newest first, from their free RSS
 * feeds. Pills narrow it to one channel, and watched videos and Shorts can be hidden. Videos
 * play in the app with the visible feed as "Up next".
 */
export default function TopicFeedScreen() {
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const { library } = useChannelInbox();
  const folder = findFolder(library, folderId);

  if (!folder) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenTopBar title="Topic not found" />
        <Text style={styles.hint}>This topic no longer exists.</Text>
      </SafeAreaView>
    );
  }

  return <TopicFeed folder={folder} />;
}

function TopicFeed({ folder }: { folder: TopicFolder }) {
  const { session } = useAuth();
  const { library, subscribedChannels } = useChannelInbox();
  const { getProgress } = useWatchProgress();
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const hideWatched = usePersistedBoolean(HIDE_WATCHED_STORAGE_KEY, false);

  const channels = useMemo(
    () => getTopicChannels(library, folder, subscribedChannels),
    [folder, library, subscribedChannels],
  );
  const channelIds = useMemo(() => channels.map((channel) => channel.channelId), [channels]);
  const feeds = useChannelFeedVideos(channelIds);
  // A channel taken out of the topic while it was selected falls back to "All".
  const channelFilter = channelIds.includes(selectedChannelId ?? '') ? selectedChannelId : null;

  const allVideos = useMemo(
    () => mergeChannelVideos(channelIds, feeds.videosByChannelId),
    [channelIds, feeds.videosByChannelId],
  );
  const { withoutShorts, isHidingShorts, isCheckingLengths } = useShortsFilter(
    session?.user.id ?? '',
    allVideos,
  );
  const visibleVideos = useMemo(
    () =>
      withoutShorts(
        filterTopicFeed(
          allVideos,
          { channelId: channelFilter, hideWatched: hideWatched.value },
          (videoId) => isVideoWatched(getProgress(videoId)),
        ),
      ),
    [allVideos, channelFilter, getProgress, hideWatched.value, withoutShorts],
  );
  const pagedVideos = useTopicFeedAsPagedVideos(
    feeds,
    visibleVideos,
    channelIds,
    isCheckingLengths,
  );
  const getVideoChannel = useVideoChannelLookup(channels);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar title={folder.name} subtitle={describeChannelCount(channels.length)} />
      {channels.length > 1 ? (
        <View style={styles.pills}>
          <ChannelFilterPills
            channels={channels}
            selectedChannelId={channelFilter}
            onSelect={setSelectedChannelId}
          />
        </View>
      ) : null}

      <PagedVideoList
        pagedVideos={pagedVideos}
        getVideoChannel={getVideoChannel}
        emptyMessage={describeEmptyFeed(channels.length, hideWatched.value, isHidingShorts)}
        header={
          <View style={styles.toolbar}>
            <Text style={styles.toolbarText} numberOfLines={2}>
              {describeFeedStatus(visibleVideos.length, feeds, isCheckingLengths)}
            </Text>
            <View style={styles.toggles}>
              <HideShortsToggle />
              <LabeledSwitch
                label="Hide watched"
                accessibilityLabel="Hide watched videos"
                isOn={hideWatched.value}
                onToggle={hideWatched.setValue}
              />
            </View>
          </View>
        }
      />
      <NavigationBarScrim />
    </SafeAreaView>
  );
}

/**
 * Presents the merged feed the way PagedVideoList expects: a single page that never loads
 * more, with pull to refresh reading every feed again. While Hide Shorts holds back videos
 * whose length is still being looked up, an empty feed shows as loading, not as empty.
 */
function useTopicFeedAsPagedVideos(
  feeds: ChannelFeedVideos,
  visibleVideos: TopicVideo[],
  channelIds: readonly string[],
  isCheckingLengths: boolean,
): PagedVideos<TopicVideo> {
  const { hasReadCache, checkProgress, unavailableChannelCount, isRefreshing, refresh } = feeds;
  const channelCount = channelIds.length;
  const hasNoVideosYet = !channelIds.some((channelId) => feeds.videosByChannelId.has(channelId));

  return useMemo<PagedVideos<TopicVideo>>(() => {
    const isWaitingForFirstVideos =
      !hasReadCache ||
      (hasNoVideosYet && checkProgress !== null) ||
      (visibleVideos.length === 0 && isCheckingLengths);
    const haveAllFeedsFailed = channelCount > 0 && unavailableChannelCount === channelCount;

    return {
      state: isWaitingForFirstVideos
        ? { status: 'loading' }
        : haveAllFeedsFailed
          ? {
              status: 'failed',
              errorMessage: "Couldn't load the uploads of this topic's channels.",
            }
          : { status: 'loaded', value: { videos: visibleVideos, nextPageToken: null } },
      isRefreshing,
      isLoadingMore: false,
      loadMoreErrorMessage: null,
      refresh,
      loadMore: loadNothingMore,
    };
  }, [
    channelCount,
    checkProgress,
    hasNoVideosYet,
    hasReadCache,
    isCheckingLengths,
    isRefreshing,
    refresh,
    unavailableChannelCount,
    visibleVideos,
  ]);
}

async function loadNothingMore(): Promise<void> {}

/** A stable function giving each video's channel, as PagedVideoList requires. */
function useVideoChannelLookup(
  channels: readonly SubscribedChannel[],
): (video: TopicVideo) => VideoChannel {
  const channelsById = useMemo(
    () => new Map(channels.map((channel) => [channel.channelId, channel])),
    [channels],
  );

  return useCallback(
    (video: TopicVideo) =>
      channelsById.get(video.channelId) ?? {
        channelId: video.channelId,
        title: '',
        thumbnailUrl: null,
      },
    [channelsById],
  );
}

function describeChannelCount(channelCount: number): string {
  return channelCount === 1 ? '1 channel' : `${channelCount} channels`;
}

function describeFeedStatus(
  videoCount: number,
  feeds: ChannelFeedVideos,
  isCheckingLengths: boolean,
): string {
  if (feeds.checkProgress) {
    return describeCheckProgress(feeds.checkProgress);
  }

  if (isCheckingLengths) {
    return SHORTS_CHECK_MESSAGE;
  }

  const videos = videoCount === 1 ? '1 video' : `${videoCount} videos`;
  const uncheckedNote = describeUncheckedChannels(feeds);
  return uncheckedNote ? `${videos} · ${uncheckedNote}` : videos;
}

function describeEmptyFeed(
  channelCount: number,
  isHidingWatched: boolean,
  isHidingShorts: boolean,
): string {
  if (channelCount === 0) {
    return 'No channels in this topic yet. On Home, long press channels and tap Topics… to add them.';
  }

  if (isHidingWatched && isHidingShorts) {
    return 'Nothing left to show. Turn off Hide watched or Hide Shorts to see more.';
  }

  if (isHidingWatched) {
    return 'You have watched everything here. Turn off Hide watched to see it again.';
  }

  return isHidingShorts
    ? 'Only Shorts here. Turn off Hide Shorts to see them.'
    : 'No uploads found for these channels.';
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  pills: {
    paddingBottom: spacing.small,
  },
  // The status sits above the two switches, which together are too wide to share its line.
  toolbar: {
    gap: spacing.extraSmall,
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
  },
  toggles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.large,
  },
  toolbarText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    padding: spacing.large,
    textAlign: 'center',
  },
});
