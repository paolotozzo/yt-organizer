import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useTVEventHandler,
  View,
  type TVRemoteEvent,
} from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import {
  EmbeddedYoutubePlayer,
  type EmbeddedYoutubePlayerHandle,
} from '@/features/player/components/EmbeddedYoutubePlayer';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { useUpNextCountdown } from '@/features/player/useUpNextCountdown';
import { getResumePositionSeconds } from '@/features/player/watchProgress';
import { isEmbedRefusedError } from '@/features/player/youtubeEmbedPage';
import { buildVideoUrl } from '@/features/videos/channelVideo';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** How far the remote's left and right buttons jump in the video. */
const REMOTE_SEEK_SECONDS = 10;

/** A playback failure belongs to the video it happened on, so the next video gets a fresh try. */
type PlaybackError = { videoId: string; errorCode: number };

/**
 * The Google TV player: YouTube's embedded player filling the screen, driven by the remote
 * (select or play/pause toggles playback, left and right jump 10 seconds, back returns to the
 * list). The rest of the row it was opened from plays next on its own, after a short countdown.
 * Videos that can't be embedded open in the YouTube app instead.
 */
export function WatchVideoScreen() {
  const { videoId } = useLocalSearchParams<{ videoId: string }>();
  const { queue } = useWatchQueue();
  const queueIndex = queue.findIndex((video) => video.videoId === videoId);

  if (queueIndex === -1) {
    return (
      <PlaybackUnavailable
        message="This video is no longer loaded."
        onOpenInYoutube={() => openVideoInYoutube(videoId)}
      />
    );
  }

  return <TvPlayer queue={queue} queueIndex={queueIndex} />;
}

function TvPlayer({ queue, queueIndex }: { queue: QueuedVideo[]; queueIndex: number }) {
  const video = queue[queueIndex];
  const nextVideo = queue[queueIndex + 1] ?? null;
  const playerRef = useRef<EmbeddedYoutubePlayerHandle>(null);
  const { getProgress, recordPosition, markWatched, rememberVideo } = useWatchProgress();
  const [playbackError, setPlaybackError] = useState<PlaybackError | null>(null);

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
  const isCountingDown = nextVideo !== null && upNextCountdown.secondsLeft !== null;

  const handleVideoEnded = useCallback(
    (endedVideoId: string) => {
      markWatched(endedVideoId);
      startUpNextCountdown();
    },
    [markWatched, startUpNextCountdown],
  );
  const handlePlayerError = useCallback(
    (errorCode: number) => setPlaybackError({ videoId: video.videoId, errorCode }),
    [video.videoId],
  );

  const currentError = playbackError?.videoId === video.videoId ? playbackError : null;
  const canPlayHere = video.isEmbeddable !== false && currentError === null;

  useRemotePlaybackControls(playerRef, canPlayHere && !isCountingDown);

  // Continues where the person is; positions are reported every few seconds and on pause.
  const openInYoutube = () =>
    openVideoInYoutube(video.videoId, getProgress(video.videoId)?.positionSeconds ?? 0);

  if (!canPlayHere) {
    const isEmbeddingRefused =
      video.isEmbeddable === false ||
      (currentError !== null && isEmbedRefusedError(currentError.errorCode));

    return (
      <PlaybackUnavailable
        message={
          isEmbeddingRefused
            ? 'The creator only allows this video to play on YouTube.'
            : 'This video could not play here.'
        }
        onOpenInYoutube={openInYoutube}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <EmbeddedYoutubePlayer
        ref={playerRef}
        videoId={video.videoId}
        startSeconds={getResumePositionSeconds(getProgress(video.videoId))}
        onProgress={recordPosition}
        onEnded={handleVideoEnded}
        onError={handlePlayerError}
        isFillingScreen
      />
      {/*
        Holds the focus over the video. The WebView takes none, and without a focused view here
        Android would move the focus to the menu under this screen. Select toggles playback.
      */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Play or pause"
        focusable={!isCountingDown}
        hasTVPreferredFocus
        onPress={() => playerRef.current?.togglePlayback()}
        style={StyleSheet.absoluteFill}
      />

      {isCountingDown ? (
        <View style={styles.upNext}>
          <Text style={styles.upNextLabel}>Up next in {upNextCountdown.secondsLeft} s</Text>
          <Text style={styles.upNextTitle} numberOfLines={2}>
            {nextVideo.title}
          </Text>
          <View style={styles.upNextActions}>
            <TvButton
              label="Play now"
              iconName="play"
              onPress={() => switchToVideo(nextVideo.videoId)}
              hasTVPreferredFocus
            />
            <TvButton label="Cancel" onPress={upNextCountdown.cancel} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Maps the remote's play/pause, rewind, fast-forward and left/right buttons to the player while
 * `isEnabled`. Android TV reports each press twice (key down and key up); only the key up counts.
 */
function useRemotePlaybackControls(
  playerRef: React.RefObject<EmbeddedYoutubePlayerHandle | null>,
  isEnabled: boolean,
) {
  const handleRemoteEvent = useCallback(
    (event: TVRemoteEvent) => {
      if (!isEnabled || isKeyDown(event)) {
        return;
      }

      switch (event.eventType) {
        // Select is handled by the focused view over the video.
        case 'playPause':
          playerRef.current?.togglePlayback();
          break;
        case 'left':
        case 'rewind':
          playerRef.current?.seekBy(-REMOTE_SEEK_SECONDS);
          break;
        case 'right':
        case 'fastForward':
          playerRef.current?.seekBy(REMOTE_SEEK_SECONDS);
          break;
      }
    },
    [isEnabled, playerRef],
  );

  useTVEventHandler(handleRemoteEvent);
}

function isKeyDown(event: TVRemoteEvent): boolean {
  return event.eventKeyAction !== undefined && Number(event.eventKeyAction) === 0;
}

function PlaybackUnavailable({
  message,
  onOpenInYoutube,
}: {
  message: string;
  onOpenInYoutube: () => void;
}) {
  return (
    <View style={[styles.screen, styles.unavailable]}>
      <Text style={styles.unavailableMessage}>{message}</Text>
      <TvButton
        label="Open in YouTube"
        iconName="open-in-new"
        onPress={onOpenInYoutube}
        hasTVPreferredFocus
      />
    </View>
  );
}

function openVideoInYoutube(videoId: string, startSeconds = 0) {
  Linking.openURL(buildVideoUrl(videoId, startSeconds)).catch((error: unknown) => {
    console.warn(`Could not open video ${videoId} in YouTube`, error);
  });
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.videoBackdrop,
  },
  upNext: {
    position: 'absolute',
    right: tvSpacing.screenHorizontal,
    bottom: tvSpacing.screenVertical * 2,
    width: 360,
    gap: tvSpacing.small,
    padding: tvSpacing.medium,
    borderRadius: 12,
    backgroundColor: colors.mediaOverlay,
  },
  upNextLabel: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  upNextTitle: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '700',
  },
  upNextActions: {
    flexDirection: 'row',
    gap: tvSpacing.medium,
    marginTop: tvSpacing.small,
  },
  unavailable: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: tvSpacing.large,
    padding: tvSpacing.screenHorizontal,
  },
  unavailableMessage: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    textAlign: 'center',
  },
});
