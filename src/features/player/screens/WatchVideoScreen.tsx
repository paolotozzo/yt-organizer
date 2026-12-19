import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  type PlayerStatus,
} from '@/features/player/components/EmbeddedYoutubePlayer';
import { PlaybackUnavailableNotice } from '@/features/player/components/PlaybackUnavailableNotice';
import { UpNextCountdownBanner } from '@/features/player/components/UpNextCountdownBanner';
import { UpNextList } from '@/features/player/components/UpNextList';
import { VideoChapterList } from '@/features/player/components/VideoChapterList';
import { VideoDescription } from '@/features/player/components/VideoDescription';
import { VideoSummary } from '@/features/player/components/VideoSummary';
import {
  useReleasePlayerReportsOnBlur,
  useWatchProgress,
} from '@/features/player/WatchProgressProvider';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { useMadeForKidsStatus } from '@/features/player/useMadeForKidsStatus';
import { useFullVideoDescription } from '@/features/player/useFullVideoDescription';
import { useRotationWhileFocused } from '@/features/player/useRotationWhileFocused';
import { useUpNextCountdown } from '@/features/player/useUpNextCountdown';
import { findCurrentChapterIndex, parseVideoChapters } from '@/features/player/videoChapters';
import { readPreviewPosition } from '@/features/player/previewHandoff';
import { getResumePositionSeconds } from '@/features/player/watchProgress';
import { isEmbedRefusedError } from '@/features/player/youtubeEmbedPage';
import { buildVideoUrl } from '@/features/videos/channelVideo';
import { SaveVideoSheet } from '@/features/videos/components/SaveVideoSheet';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';
import { useTranslation } from 'react-i18next';

const TOP_BAR_AVATAR_SIZE = 32;
const MAX_UP_NEXT_VIDEOS = 10;
const LANDSCAPE_END_CARD_MAX_WIDTH = 480;
/** The desktop player grows with the window up to this width, like YouTube's. */
const DESKTOP_PLAYER_MAX_WIDTH = 1280;
const DESKTOP_UP_NEXT_WIDTH = 400;

/** A playback failure belongs to the video it happened on, so the next video gets a fresh try. */
type PlaybackError = { videoId: string; errorCode: number };

/** The last position the player reported, or was sent to, for the video it belongs to. */
type PlaybackPosition = { videoId: string; seconds: number };

/**
 * Plays a video in YouTube's embedded player, with its details, share and save, and the
 * rest of the list it was opened from as "Up next", which plays on its own a few seconds after
 * each video ends. Everything shown comes from data already
 * loaded, so opening a video costs no API quota. Turning the phone sideways shows only the
 * video, filling the screen, and the countdown in its place once it ends.
 */
export function WatchVideoScreen() {
  const { videoId } = useLocalSearchParams<{ videoId: string }>();
  const queue = useWatchQueue();
  const queueIndex = queue.findIndex((video) => video.videoId === videoId);

  if (queueIndex === -1) {
    return <VideoNotLoadedScreen videoId={videoId} />;
  }

  return <WatchVideoContents queue={queue} queueIndex={queueIndex} />;
}

function WatchVideoContents({ queue, queueIndex }: { queue: QueuedVideo[]; queueIndex: number }) {
  const { t } = useTranslation();
  const video = queue[queueIndex];
  const isMadeForKids = useMadeForKidsStatus(queue, queueIndex);
  const upNextVideos = queue.slice(queueIndex + 1, queueIndex + 1 + MAX_UP_NEXT_VIDEOS);
  const nextVideo = upNextVideos[0] ?? null;
  const now = useCurrentTime();
  const playerRef = useRef<EmbeddedYoutubePlayerHandle>(null);
  const { getLatestProgress, recordPosition, markWatched, rememberVideo } = useWatchProgress();
  useReleasePlayerReportsOnBlur();
  const [playbackError, setPlaybackError] = useState<PlaybackError | null>(null);
  const [isSaveSheetVisible, setIsSaveSheetVisible] = useState(false);
  const detailsBottomPadding = useNavigationBarClearance(spacing.extraLarge);
  const [playbackPosition, setPlaybackPosition] = useState<PlaybackPosition | null>(null);
  const windowSize = useWindowDimensions();
  const { isDesktop, hasRoomForSidePanel } = useDesktopLayout();
  // A desktop browser window is wider than tall too, but keeps the desktop layout.
  const isLandscape = !isDesktop && windowSize.width > windowSize.height;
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
  const isShowingLandscapeEndCard =
    isLandscape && nextVideo !== null && upNextCountdown.secondsLeft !== null;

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
    openVideoInYoutube(video.videoId, getLatestProgress(video.videoId)?.positionSeconds ?? 0);

  const handlePlayerError = useCallback(
    (errorCode: number) => setPlaybackError({ videoId: video.videoId, errorCode }),
    [video.videoId],
  );

  // A video opened from its hover preview (web app) continues where the preview got to.
  const [previewStart] = useState(() => {
    const positionSeconds = readPreviewPosition(video.videoId);
    return positionSeconds === null ? null : { videoId: video.videoId, positionSeconds };
  });
  const startSeconds =
    previewStart?.videoId === video.videoId
      ? previewStart.positionSeconds
      : getResumePositionSeconds(getLatestProgress(video.videoId));
  const description = useFullVideoDescription(video);
  const chapters = useMemo(
    () => parseVideoChapters(description ?? '', video.durationSeconds),
    [description, video.durationSeconds],
  );
  // Reported every few seconds while playing and whenever playback starts or pauses, which is
  // close enough to follow chapters that last at least ten seconds.
  const positionSeconds =
    playbackPosition?.videoId === video.videoId ? playbackPosition.seconds : startSeconds;
  const currentChapterIndex = findCurrentChapterIndex(chapters, positionSeconds);

  const handleProgress = useCallback(
    (
      progressVideoId: string,
      progressSeconds: number,
      durationSeconds: number,
      isPlaying: boolean,
    ) => {
      recordPosition(progressVideoId, progressSeconds, durationSeconds, isPlaying);
      setPlaybackPosition({ videoId: progressVideoId, seconds: progressSeconds });
    },
    [recordPosition],
  );
  const handleStatus = useCallback(
    (status: PlayerStatus) =>
      setPlaybackPosition({ videoId: status.videoId, seconds: status.positionSeconds }),
    [],
  );
  const seekTo = (seconds: number) => {
    playerRef.current?.seekTo(seconds);
    setPlaybackPosition({ videoId: video.videoId, seconds });
  };

  const topBar = (
    <ScreenTopBar
      title={video.channelTitle}
      subtitle={t('player.positionInList', { position: queueIndex + 1, count: queue.length })}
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
        accessibilityLabel={t('player.allVideosFrom', { channel: video.channelTitle })}
        onPress={() =>
          router.dismissTo({
            pathname: '/channels/[channelId]',
            params: { channelId: video.channelId },
          })
        }
      />
    </ScreenTopBar>
  );

  // Sideways, the up next countdown takes the player's place once the video has ended, since
  // nothing may be drawn over YouTube's player. The player stays mounted, collapsed, so
  // cancelling shows it again where it ended instead of reloading it.
  const videoArea = (
    <View
      style={[
        isLandscape && styles.landscapeVideoArea,
        isShowingLandscapeEndCard && styles.collapsedVideoArea,
      ]}
    >
      {canPlayHere ? (
        <EmbeddedYoutubePlayer
          ref={playerRef}
          videoId={video.videoId}
          startSeconds={startSeconds}
          onProgress={handleProgress}
          onEnded={handleVideoEnded}
          onError={handlePlayerError}
          onStatus={handleStatus}
          isFillingScreen={isLandscape}
          isMadeForKids={isMadeForKids}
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
    </View>
  );

  const upNextCountdownBanner =
    nextVideo && upNextCountdown.secondsLeft !== null ? (
      <View style={isLandscape ? styles.landscapeEndCard : styles.portraitCountdown}>
        <UpNextCountdownBanner
          nextVideo={nextVideo}
          secondsLeft={upNextCountdown.secondsLeft}
          onPlayNow={() => switchToVideo(nextVideo.videoId)}
          onCancel={upNextCountdown.cancel}
          style={isLandscape && styles.landscapeEndCardBanner}
        />
      </View>
    ) : null;

  const videoDetails = (
    <>
      <VideoSummary video={video} now={now} />
      <VideoChapterList
        chapters={chapters}
        currentChapterIndex={currentChapterIndex}
        onChapterPress={(chapter) => seekTo(chapter.startSeconds)}
      />
      <View style={styles.actions}>
        <PillButton
          iconName="share-variant-outline"
          label={t('player.share')}
          onPress={() => shareVideo(video)}
        />
        <PillButton
          iconName="playlist-plus"
          label={t('common.save')}
          onPress={() => setIsSaveSheetVisible(true)}
        />
        <PillButton
          iconName="open-in-new"
          label={t('player.youtube')}
          accessibilityHint={t('player.opensInYoutubeHint')}
          onPress={openInYoutube}
        />
      </View>
      {description ? (
        <VideoDescription description={description} onTimestampPress={seekTo} />
      ) : null}
    </>
  );

  const upNextList = (
    <UpNextList
      videos={upNextVideos}
      onVideoPress={(upNextVideo) => switchToVideo(upNextVideo.videoId)}
    />
  );

  const saveSheet = (
    <SaveVideoSheet
      video={isSaveSheetVisible ? video : null}
      channel={{
        channelId: video.channelId,
        title: video.channelTitle,
        thumbnailUrl: video.channelThumbnailUrl,
      }}
      onClose={() => setIsSaveSheetVisible(false)}
    />
  );

  if (isDesktop) {
    // The web app's desktop layout, as on YouTube's website: the player and its details on the
    // left, up next in a column on the right, or below the details in a narrower window.
    return (
      <View style={styles.screen}>
        {topBar}
        <View style={styles.desktopColumns}>
          <ScrollView style={styles.desktopMainColumn} contentContainerStyle={styles.desktopMain}>
            {videoArea}
            {upNextCountdownBanner}
            <View style={styles.desktopDetails}>
              {videoDetails}
              {hasRoomForSidePanel ? null : upNextList}
            </View>
          </ScrollView>
          {hasRoomForSidePanel ? (
            <ScrollView
              style={styles.desktopSideColumn}
              contentContainerStyle={styles.desktopSide}
            >
              {upNextList}
            </ScrollView>
          ) : null}
        </View>
        {saveSheet}
      </View>
    );
  }

  return (
    // Every part keeps its place in the tree when rotating, so the player isn't reloaded.
    <SafeAreaView
      style={[styles.screen, isLandscape && styles.landscapeScreen]}
      edges={isLandscape ? ['left', 'right'] : ['top', 'left', 'right']}
    >
      <StatusBar hidden={isLandscape} />
      {isLandscape ? null : topBar}
      {videoArea}
      {upNextCountdownBanner}

      {isLandscape ? null : (
        <ScrollView
          contentContainerStyle={[styles.details, { paddingBottom: detailsBottomPadding }]}
        >
          {videoDetails}
          {upNextList}
        </ScrollView>
      )}

      {saveSheet}
      {isLandscape ? null : <NavigationBarScrim />}
    </SafeAreaView>
  );
}

/** Reached only by a link to a video that isn't in any loaded list, e.g. after a reload. */
function VideoNotLoadedScreen({ videoId }: { videoId: string }) {
  const { t } = useTranslation();
  return (
    <SafeAreaView style={styles.screen}>
      <ScreenTopBar title={t('player.videoTitle')} />
      <View style={styles.notLoaded}>
        <Text style={styles.notLoadedMessage}>
          {t('player.notLoadedPhone')}
        </Text>
        <PillButton
          iconName="open-in-new"
          label={t('player.openInYoutube')}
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
  landscapeVideoArea: {
    flex: 1,
  },
  // Kept laid out rather than hidden with display: 'none', which would unmount the native
  // WebView and reload the player.
  collapsedVideoArea: {
    flex: 0,
    height: 0,
    overflow: 'hidden',
  },
  landscapeEndCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.large,
  },
  landscapeEndCardBanner: {
    width: '100%',
    maxWidth: LANDSCAPE_END_CARD_MAX_WIDTH,
  },
  details: {
    gap: spacing.medium,
    padding: spacing.medium,
  },
  desktopColumns: {
    flex: 1,
    flexDirection: 'row',
  },
  desktopMainColumn: {
    flex: 1,
  },
  desktopMain: {
    width: '100%',
    maxWidth: DESKTOP_PLAYER_MAX_WIDTH,
    alignSelf: 'center',
    padding: spacing.large,
    paddingTop: spacing.small,
    gap: spacing.medium,
  },
  desktopDetails: {
    gap: spacing.medium,
  },
  desktopSideColumn: {
    width: DESKTOP_UP_NEXT_WIDTH,
    flexGrow: 0,
  },
  desktopSide: {
    paddingRight: spacing.large,
    paddingTop: spacing.small,
    paddingBottom: spacing.large,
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
