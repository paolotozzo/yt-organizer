import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { IconButton } from '@/components/IconButton';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { PillButton } from '@/components/PillButton';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import {
  EmbeddedYoutubePlayer,
  type EmbeddedYoutubePlayerHandle,
} from '@/features/player/components/EmbeddedYoutubePlayer';
import { PlaybackUnavailableNotice } from '@/features/player/components/PlaybackUnavailableNotice';
import { UpNextCountdownBanner } from '@/features/player/components/UpNextCountdownBanner';
import { UpNextList } from '@/features/player/components/UpNextList';
import { VideoDescription } from '@/features/player/components/VideoDescription';
import { VideoSummary } from '@/features/player/components/VideoSummary';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { useRotationWhileFocused } from '@/features/player/useRotationWhileFocused';
import { useUpNextCountdown } from '@/features/player/useUpNextCountdown';
import { getResumePositionSeconds } from '@/features/player/watchProgress';
import { isEmbedRefusedError } from '@/features/player/youtubeEmbedPage';
import { buildVideoUrl } from '@/features/videos/channelVideo';
import { SaveVideoSheet } from '@/features/videos/components/SaveVideoSheet';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';

const TOP_BAR_AVATAR_SIZE = 32;
const MAX_UP_NEXT_VIDEOS = 10;

/** A playback failure belongs to the video it happened on, so the next video gets a fresh try. */
type PlaybackError = { videoId: string; errorCode: number };

/**
 * Plays a video in YouTube's embedded player, with its details, share and save, and the
 * rest of the list it was opened from as "Up next", which plays on its own a few seconds after
 * each video ends. Everything shown comes from data already
 * loaded, so opening a video costs no API quota. Turning the phone sideways shows only the
 * video, filling the screen.
 */
export default function WatchVideoScreen() {
  const { videoId } = useLocalSearchParams<{ videoId: string }>();
  const { queue } = useWatchQueue();
  const queueIndex = queue.findIndex((video) => video.videoId === videoId);

  if (queueIndex === -1) {
    return <VideoNotLoadedScreen videoId={videoId} />;
  }

  return <WatchVideoContents queue={queue} queueIndex={queueIndex} />;
}

function WatchVideoContents({ queue, queueIndex }: { queue: QueuedVideo[]; queueIndex: number }) {
  const video = queue[queueIndex];
  const upNextVideos = queue.slice(queueIndex + 1, queueIndex + 1 + MAX_UP_NEXT_VIDEOS);
  const nextVideo = upNextVideos[0] ?? null;
  const now = useCurrentTime();
  const playerRef = useRef<EmbeddedYoutubePlayerHandle>(null);
  const { getProgress, recordPosition, markWatched, rememberVideo } = useWatchProgress();
  const [playbackError, setPlaybackError] = useState<PlaybackError | null>(null);
  const [isSaveSheetVisible, setIsSaveSheetVisible] = useState(false);
  const windowSize = useWindowDimensions();
  const isLandscape = windowSize.width > windowSize.height;
  useRotationWhileFocused();

  useEffect(() => {
    rememberVideo(video);
  }, [rememberVideo, video]);

  const switchToVideo = useCallback(
    (nextVideoId: string) => router.setParams({ videoId: nextVideoId }),
    [],
  );
  const upNextCountdown = useUpNextCountdown(
    video.videoId,
    nextVideo?.videoId ?? null,
    switchToVideo,
  );
  const startUpNextCountdown = upNextCountdown.start;

  const handleVideoEnded = useCallback(
    (endedVideoId: string) => {
      markWatched(endedVideoId);
      startUpNextCountdown();
    },
    [markWatched, startUpNextCountdown],
  );

  const currentError = playbackError?.videoId === video.videoId ? playbackError : null;
  const canPlayHere = video.isEmbeddable !== false && currentError === null;
  // Continues where the user is; positions are reported every few seconds and on pause.
  const openInYoutube = () =>
    openVideoInYoutube(video.videoId, getProgress(video.videoId)?.positionSeconds ?? 0);

  const handlePlayerError = useCallback(
    (errorCode: number) => setPlaybackError({ videoId: video.videoId, errorCode }),
    [video.videoId],
  );

  return (
    // Every part keeps its place in the tree when rotating, so the player isn't reloaded.
    <SafeAreaView
      style={[styles.screen, isLandscape && styles.landscapeScreen]}
      edges={isLandscape ? ['left', 'right'] : ['top', 'left', 'right']}
    >
      <StatusBar hidden={isLandscape} />
      {isLandscape ? null : (
        <ScreenTopBar
          title={video.channelTitle}
          subtitle={`${queueIndex + 1} of ${queue.length} in this list`}
          leading={
            <Avatar
              imageUrl={video.channelThumbnailUrl}
              name={video.channelTitle}
              size={TOP_BAR_AVATAR_SIZE}
            />
          }
        >
          <IconButton
            iconName="view-list-outline"
            color={colors.accent}
            accessibilityLabel={`All videos from ${video.channelTitle}`}
            onPress={() =>
              router.dismissTo({
                pathname: '/channels/[channelId]',
                params: { channelId: video.channelId },
              })
            }
          />
        </ScreenTopBar>
      )}

      {canPlayHere ? (
        <EmbeddedYoutubePlayer
          ref={playerRef}
          videoId={video.videoId}
          startSeconds={getResumePositionSeconds(getProgress(video.videoId))}
          onProgress={recordPosition}
          onEnded={handleVideoEnded}
          onError={handlePlayerError}
          isFillingScreen={isLandscape}
        />
      ) : (
        <PlaybackUnavailableNotice
          isEmbeddingRefused={
            video.isEmbeddable === false ||
            (currentError !== null && isEmbedRefusedError(currentError.errorCode))
          }
          onOpenInYoutube={openInYoutube}
        />
      )}

      {nextVideo && upNextCountdown.secondsLeft !== null ? (
        <UpNextCountdownBanner
          nextVideo={nextVideo}
          secondsLeft={upNextCountdown.secondsLeft}
          onPlayNow={() => switchToVideo(nextVideo.videoId)}
          onCancel={upNextCountdown.cancel}
          style={isLandscape ? styles.landscapeCountdown : styles.portraitCountdown}
        />
      ) : null}

      {isLandscape ? null : (
        <ScrollView contentContainerStyle={styles.details}>
          <VideoSummary video={video} now={now} />
          <View style={styles.actions}>
            <PillButton
              iconName="share-variant-outline"
              label="Share"
              onPress={() => shareVideo(video)}
            />
            <PillButton
              iconName="playlist-plus"
              label="Save"
              onPress={() => setIsSaveSheetVisible(true)}
            />
            <PillButton
              iconName="open-in-new"
              label="YouTube"
              accessibilityHint="Opens this video in the YouTube app"
              onPress={openInYoutube}
            />
          </View>
          {video.description ? (
            <VideoDescription
              description={video.description}
              onTimestampPress={(seconds) => playerRef.current?.seekTo(seconds)}
            />
          ) : null}
          <UpNextList
            videos={upNextVideos}
            onVideoPress={(upNextVideo) => switchToVideo(upNextVideo.videoId)}
          />
        </ScrollView>
      )}

      <SaveVideoSheet
        video={isSaveSheetVisible ? video : null}
        channel={{
          channelId: video.channelId,
          title: video.channelTitle,
          thumbnailUrl: video.channelThumbnailUrl,
        }}
        onClose={() => setIsSaveSheetVisible(false)}
      />
      {isLandscape ? null : <NavigationBarScrim />}
    </SafeAreaView>
  );
}

/** Reached only by a link to a video that isn't in any loaded list, e.g. after a reload. */
function VideoNotLoadedScreen({ videoId }: { videoId: string }) {
  return (
    <SafeAreaView style={styles.screen}>
      <ScreenTopBar title="Video" />
      <View style={styles.notLoaded}>
        <Text style={styles.notLoadedMessage}>
          This video is no longer loaded. Open it again from its channel or list.
        </Text>
        <PillButton
          iconName="open-in-new"
          label="Open in YouTube"
          onPress={() => openVideoInYoutube(videoId)}
        />
      </View>
    </SafeAreaView>
  );
}

function openVideoInYoutube(videoId: string, startSeconds = 0) {
  Linking.openURL(buildVideoUrl(videoId, startSeconds)).catch((error: unknown) => {
    console.warn(`Could not open video ${videoId} in YouTube`, error);
  });
}

function shareVideo(video: QueuedVideo) {
  Share.share({ title: video.title, message: buildVideoUrl(video.videoId) }).catch(
    (error: unknown) => console.warn(`Could not share video ${video.videoId}`, error),
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  landscapeScreen: {
    backgroundColor: colors.videoBackdrop,
  },
  portraitCountdown: {
    marginHorizontal: spacing.medium,
    marginTop: spacing.medium,
  },
  // Over the bottom of the full-screen video, clear of YouTube's own controls at the edges.
  landscapeCountdown: {
    position: 'absolute',
    right: spacing.large,
    bottom: spacing.extraLarge * 2,
    width: 360,
  },
  details: {
    gap: spacing.medium,
    padding: spacing.medium,
    paddingBottom: spacing.extraLarge,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.small,
  },
  notLoaded: {
    alignItems: 'center',
    gap: spacing.medium,
    padding: spacing.large,
  },
  notLoadedMessage: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
