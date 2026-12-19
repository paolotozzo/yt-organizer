import { useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LabeledSwitch } from "@/components/LabeledSwitch";
import { NavigationBarScrim } from "@/components/NavigationBarScrim";
import { ScreenTopBar } from "@/components/ScreenTopBar";
import { describeDataStatus } from "@/features/dataStatus/describeDataStatus";
import { findFolder, type TopicFolder } from "@/features/folders/folderLibrary";
import { useChannelInbox } from "@/features/inbox/ChannelInboxProvider";
import { useDesktopLayout } from "@/features/layout/desktopLayout";
import { useWatchProgress } from "@/features/player/WatchProgressProvider";
import { isVideoWatched } from "@/features/player/watchProgress";
import { useAccountPreference } from "@/features/preferences/AccountPreferencesProvider";
import type { VideoChannel } from "@/features/savedLists/SavedVideoListsProvider";
import { HideShortsToggle } from "@/features/shorts/components/HideShortsToggle";
import { useShortsFilter } from "@/features/shorts/useShortsFilter";
import { useWithLongVideoFeeds } from "@/features/shorts/useWithLongVideoFeeds";
import type { SubscribedChannel } from "@/features/subscriptions/subscribedChannel";
import { ChannelFilterPills } from "@/features/topics/components/ChannelFilterPills";
import { getTopicChannels } from "@/features/topics/topicChannels";
import {
  filterTopicFeed,
  mergeChannelVideos,
  type TopicVideo,
} from "@/features/topics/topicFeed";
import {
  useChannelFeedVideos,
  type ChannelFeedVideos,
} from "@/features/topics/useChannelFeedVideos";
import { PagedVideoList } from "@/features/videos/components/PagedVideoList";
import type { PagedVideos } from "@/features/videos/usePagedVideos";
import { colors, spacing } from "@/theme/colors";
import { useCurrentTime } from "@/utils/useCurrentTime";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n/i18n";

/**
 * A topic's feed: the newest uploads of all its channels, newest first, from their free RSS
 * feeds. Pills narrow it to one channel, and watched videos and Shorts can be hidden. Videos
 * play in the app with the visible feed as "Up next".
 */
export default function TopicFeedScreen() {
  const { t } = useTranslation();
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const { library } = useChannelInbox();
  const folder = findFolder(library, folderId);

  if (!folder) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenTopBar title={t("topics.feed.notFoundTitle")} />
        <Text style={styles.hint}>{t("topics.feed.notFoundMessage")}</Text>
      </SafeAreaView>
    );
  }

  return <TopicFeed folder={folder} />;
}

function TopicFeed({ folder }: { folder: TopicFolder }) {
  const { t } = useTranslation();
  const { library, subscribedChannels } = useChannelInbox();
  const { getProgress } = useWatchProgress();
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(
    null,
  );
  const now = useCurrentTime();
  const hideWatched = useAccountPreference("hideWatched");

  const channels = useMemo(
    () => getTopicChannels(library, folder, subscribedChannels),
    [folder, library, subscribedChannels],
  );
  const channelIds = useMemo(
    () => channels.map((channel) => channel.channelId),
    [channels],
  );
  const feeds = useChannelFeedVideos(channelIds);
  const videosByChannelId = useWithLongVideoFeeds(
    channelIds,
    feeds.videosByChannelId,
  );
  // A channel taken out of the topic while it was selected falls back to "All".
  const channelFilter = channelIds.includes(selectedChannelId ?? "")
    ? selectedChannelId
    : null;

  const allVideos = useMemo(
    () => mergeChannelVideos(channelIds, videosByChannelId),
    [channelIds, videosByChannelId],
  );
  const { withoutShorts, isHidingShorts, isCheckingLengths } =
    useShortsFilter(allVideos);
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
  const { isDesktop } = useDesktopLayout();
  const channelFilterControl =
    channels.length > 1 ? (
      <ChannelFilterPills
        channels={channels}
        selectedChannelId={channelFilter}
        onSelect={setSelectedChannelId}
      />
    ) : null;
  const statusText = (
    <Text
      style={[styles.toolbarText, isDesktop && styles.desktopToolbarText]}
      numberOfLines={2}
    >
      {describeDataStatus({
        feeds,
        isCheckingForShorts: isCheckingLengths,
        usualText: describeVideoCount(visibleVideos.length),
        now,
      })}
    </Text>
  );
  const toggles = (
    <View style={styles.toggles}>
      <HideShortsToggle />
      <LabeledSwitch
        label={t("topics.feed.hideWatched")}
        accessibilityLabel={t("topics.feed.hideWatchedLabel")}
        isOn={hideWatched.value}
        onToggle={hideWatched.setValue}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <ScreenTopBar
        title={folder.name}
        subtitle={describeChannelCount(channels.length)}
      />
      {isDesktop ? (
        // One line in the desktop layout: the channel dropdown, the status, then the switches.
        <View style={styles.desktopToolbar}>
          {channelFilterControl}
          {statusText}
          {toggles}
        </View>
      ) : channelFilterControl ? (
        <View style={styles.pills}>{channelFilterControl}</View>
      ) : null}

      <PagedVideoList
        pagedVideos={pagedVideos}
        getVideoChannel={getVideoChannel}
        emptyMessage={describeEmptyFeed(
          channels.length,
          hideWatched.value,
          isHidingShorts,
        )}
        header={
          isDesktop ? undefined : (
            <View style={styles.toolbar}>
              {statusText}
              {toggles}
            </View>
          )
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
  const { t } = useTranslation();
  const {
    hasReadCache,
    checkProgress,
    unavailableChannelCount,
    isRefreshing,
    refresh,
  } = feeds;
  const channelCount = channelIds.length;
  const hasNoVideosYet = !channelIds.some((channelId) =>
    feeds.videosByChannelId.has(channelId),
  );

  return useMemo<PagedVideos<TopicVideo>>(() => {
    const isWaitingForFirstVideos =
      !hasReadCache ||
      (hasNoVideosYet && checkProgress !== null) ||
      (visibleVideos.length === 0 && isCheckingLengths);
    const haveAllFeedsFailed =
      channelCount > 0 && unavailableChannelCount === channelCount;

    return {
      state: isWaitingForFirstVideos
        ? { status: "loading" }
        : haveAllFeedsFailed
          ? {
              status: "failed",
              errorMessage: t("topics.feed.loadFailed"),
            }
          : {
              status: "loaded",
              value: { videos: visibleVideos, nextPageToken: null },
            },
      isRefreshing,
      isChecking: checkProgress !== null,
      // What failed is told in the status line above the list.
      problem: null,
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
    t,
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
        title: "",
        thumbnailUrl: null,
      },
    [channelsById],
  );
}

function describeChannelCount(channelCount: number): string {
  return i18n.t("common.channelCount", { count: channelCount });
}

function describeVideoCount(videoCount: number): string {
  return i18n.t("common.videoCount", { count: videoCount });
}

function describeEmptyFeed(
  channelCount: number,
  isHidingWatched: boolean,
  isHidingShorts: boolean,
): string {
  if (channelCount === 0) {
    return i18n.t("topics.feed.emptyNoChannels");
  }

  if (isHidingWatched && isHidingShorts) {
    return i18n.t("topics.feed.emptyAllHidden");
  }

  if (isHidingWatched) {
    return i18n.t("topics.feed.emptyAllWatched");
  }

  return isHidingShorts
    ? i18n.t("topics.feed.emptyOnlyShorts")
    : i18n.t("topics.feed.emptyNoUploads");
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
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.large,
  },
  toolbarText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  // Lined up with the video grid below it.
  desktopToolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.medium,
    minHeight: 40,
    paddingHorizontal: spacing.large,
    paddingBottom: spacing.small,
  },
  desktopToolbarText: {
    flex: 1,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    padding: spacing.large,
    textAlign: "center",
  },
});
