import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { useTvFocusWhen } from '@/components/tv/useTvFocusWhen';
import {
  EmbeddedYoutubePlayer,
  type EmbeddedYoutubePlayerHandle,
} from '@/features/player/components/EmbeddedYoutubePlayer';
import { TvPlayerControlStrip } from '@/features/player/components/tv/TvPlayerControlStrip';
import { TvPlayerSettingsPanel } from '@/features/player/components/tv/TvPlayerSettingsPanel';
import { TvSaveVideoPanel } from '@/features/player/components/tv/TvSaveVideoPanel';
import { TvVideoDescriptionPanel } from '@/features/player/components/tv/TvVideoDescriptionPanel';
import { TvVideoSharePanel } from '@/features/player/components/tv/TvVideoSharePanel';
import {
  useReleasePlayerReportsOnBlur,
  useWatchProgress,
} from '@/features/player/WatchProgressProvider';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { useFullVideoDescriptionState } from '@/features/player/useFullVideoDescription';
import { useMadeForKidsStatus } from '@/features/player/useMadeForKidsStatus';
import { useTvPlayerControls } from '@/features/player/useTvPlayerControls';
import { useUpNextCountdown } from '@/features/player/useUpNextCountdown';
import { parseVideoChapters, type VideoChapter } from '@/features/player/videoChapters';
import { getResumePositionSeconds } from '@/features/player/watchProgress';
import type { SubtitlesReport } from '@/features/player/videoSubtitles';
import { isEmbedRefusedError } from '@/features/player/youtubeEmbedPage';
import { buildVideoUrl } from '@/features/videos/channelVideo';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useStableCallback } from '@/utils/useStableCallback';
import { i18n } from '@/i18n/i18n';

/** A playback failure belongs to the video it happened on, so the next video gets a fresh try. */
type PlaybackError = { videoId: string; errorCode: number };

/** What shows beside the shrunk video. */
type SidePanel = 'save' | 'description' | 'settings' | 'share';

/**
 * The Google TV player: YouTube's embedded player filling the screen, driven by the remote.
 * Any button brings up a control strip below the video (see useTvPlayerControls), with the
 * video's chapters when its description lists them, and buttons that shrink the video beside a
 * panel (see TvPlayerSidePanel) to save it, read its details, change the speed or the subtitles, or share its link;
 * select or play/pause toggles playback, and Back returns to the list. The rest of the row it was
 * opened from plays next on its own, after a short countdown. Videos that can't be embedded open
 * in the YouTube app instead.
 */
export function WatchVideoScreen() {
  const { videoId } = useLocalSearchParams<{ videoId: string }>();
  const queue = useWatchQueue();
  const queueIndex = queue.findIndex((video) => video.videoId === videoId);

  if (queueIndex === -1) {
    return (
      <PlaybackUnavailable
        message={i18n.t('player.notLoadedTv')}
        onOpenInYoutube={() => openVideoInYoutube(videoId)}
      />
    );
  }

  return <TvPlayer queue={queue} queueIndex={queueIndex} />;
}

function TvPlayer({ queue, queueIndex }: { queue: QueuedVideo[]; queueIndex: number }) {
  const video = queue[queueIndex];
  const isMadeForKids = useMadeForKidsStatus(queue, queueIndex);
  const previousVideo = queue[queueIndex - 1] ?? null;
  const nextVideo = queue[queueIndex + 1] ?? null;
  const now = useCurrentTime();
  const playerRef = useRef<EmbeddedYoutubePlayerHandle>(null);
  const { getLatestProgress, recordPosition, markWatched, rememberVideo } = useWatchProgress();
  useReleasePlayerReportsOnBlur();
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

  const [openPanel, setOpenPanel] = useState<SidePanel | null>(null);
  const isPanelOpen = openPanel !== null;
  const controls = useTvPlayerControls(
    playerRef,
    video.videoId,
    canPlayHere && !isCountingDown && !isPanelOpen,
  );
  const { showControls, seekTo, statusStore } = controls;
  const closePanel = useCallback(() => {
    setOpenPanel(null);
    // Back on the strip, as in YouTube's TV app, rather than on the hidden focus holder.
    showControls();
  }, [showControls]);
  const { description, hasFailed: hasDescriptionFailed } = useFullVideoDescriptionState(video);
  const chapters = useMemo(
    () => parseVideoChapters(description ?? '', video.durationSeconds),
    [description, video.durationSeconds],
  );

  // The strip's handlers are stable, so that it only renders for what it shows (see
  // TvPlayerControlStrip).
  // Continues where the person is; positions are reported every few seconds and on pause.
  const openInYoutube = useStableCallback(() =>
    openVideoInYoutube(video.videoId, getLatestProgress(video.videoId)?.positionSeconds ?? 0),
  );
  const playPreviousVideo = useStableCallback(() => {
    if (previousVideo) {
      switchToVideo(previousVideo.videoId);
    }
  });
  const playNextVideo = useStableCallback(() => {
    if (nextVideo) {
      switchToVideo(nextVideo.videoId);
    }
  });
  const openSaving = useCallback(() => setOpenPanel('save'), []);
  const openDescription = useCallback(() => setOpenPanel('description'), []);
  const [subtitles, setSubtitles] = useState<SubtitlesReport | null>(null);
  const openSettings = useCallback(() => {
    playerRef.current?.requestSubtitles();
    setOpenPanel('settings');
  }, []);
  const openSharing = useCallback(() => setOpenPanel('share'), []);
  const seekToChapter = useCallback(
    (chapter: VideoChapter) => seekTo(chapter.startSeconds),
    [seekTo],
  );

  const isFocusHolderInUse = !controls.areControlsVisible && !isCountingDown && !isPanelOpen;
  const focusHolderRef = useRef<TvFocusableView | null>(null);
  const focusHolderFocus = useTvFocusWhen(focusHolderRef, isFocusHolderInUse);

  if (!canPlayHere) {
    const isEmbeddingRefused =
      video.isEmbeddable === false ||
      (currentError !== null && isEmbedRefusedError(currentError.errorCode));

    return (
      <PlaybackUnavailable
        message={
          isEmbeddingRefused
            ? i18n.t('player.youtubeOnly')
            : i18n.t('player.couldNotPlay')
        }
        onOpenInYoutube={openInYoutube}
      />
    );
  }

  return (
    <View style={[styles.screen, isPanelOpen && styles.screenWithPanel]}>
      <View style={[styles.video, isPanelOpen && styles.videoBesidePanel]}>
        <EmbeddedYoutubePlayer
          ref={playerRef}
          videoId={video.videoId}
          startSeconds={getResumePositionSeconds(getLatestProgress(video.videoId))}
          onProgress={recordPosition}
          onEnded={handleVideoEnded}
          onError={handlePlayerError}
          onStatus={controls.handleStatus}
          onSubtitles={setSubtitles}
          isFillingScreen
          showsYoutubeControls={false}
          isMadeForKids={isMadeForKids}
        />
      </View>
      {/*
        Holds the focus while the control strip is hidden. The WebView takes none, and without a
        focused view here Android would move the focus to the menu under this screen. It is a
        single transparent pixel, so nothing is drawn over YouTube's player. The focus is sent
        back to it each time the strip hides.
      */}
      <Pressable
        ref={focusHolderRef}
        accessibilityRole="button"
        accessibilityLabel={i18n.t('player.playOrPause')}
        focusable={isFocusHolderInUse}
        hasTVPreferredFocus
        onFocus={focusHolderFocus.onFocus}
        onBlur={focusHolderFocus.onBlur}
        onPress={controls.togglePlayback}
        style={styles.focusHolder}
      />

      <TvPlayerControlStrip
        video={video}
        now={now}
        isVisible={controls.areControlsVisible}
        statusStore={statusStore}
        onProgressBarFocusChange={controls.setIsProgressBarFocused}
        onTogglePlayback={controls.togglePlayback}
        onPrevious={previousVideo ? playPreviousVideo : null}
        onNext={nextVideo ? playNextVideo : null}
        onSave={openSaving}
        onShowDescription={openDescription}
        onShowSettings={openSettings}
        onShare={openSharing}
        onOpenInYoutube={openInYoutube}
        chapters={chapters}
        onChapterSelect={seekToChapter}
      />

      {openPanel === 'save' ? (
        <TvSaveVideoPanel key={video.videoId} video={video} onClose={closePanel} />
      ) : openPanel === 'description' ? (
        <TvVideoDescriptionPanel
          video={video}
          description={description}
          hasDescriptionFailed={hasDescriptionFailed}
          now={now}
          onClose={closePanel}
        />
      ) : openPanel === 'settings' ? (
        <TvPlayerSettingsPanel
          videoId={video.videoId}
          statusStore={statusStore}
          subtitles={subtitles?.videoId === video.videoId ? subtitles : null}
          onPlaybackRateChange={(rate) => playerRef.current?.setPlaybackRate(rate)}
          onSubtitlesChange={(choice) => playerRef.current?.setSubtitles(choice)}
          onClose={closePanel}
        />
      ) : openPanel === 'share' ? (
        <TvVideoSharePanel video={video} onClose={closePanel} />
      ) : null}

      {isCountingDown ? (
        <View style={styles.upNext}>
          <View style={styles.upNextTexts}>
            <Text style={styles.upNextLabel}>
              {i18n.t('player.upNextIn', { seconds: upNextCountdown.secondsLeft })}
            </Text>
            <Text style={styles.upNextTitle} numberOfLines={1}>
              {nextVideo.title}
            </Text>
          </View>
          <View style={styles.upNextActions}>
            <TvButton
              label={i18n.t('player.playNow')}
              iconName="play"
              onPress={() => switchToVideo(nextVideo.videoId)}
              hasTVPreferredFocus
            />
            <TvButton label={i18n.t('common.cancel')} onPress={upNextCountdown.cancel} />
          </View>
        </View>
      ) : null}
    </View>
  );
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
        label={i18n.t('player.openInYoutube')}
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
  // With a panel open, the video shrinks to a 16:9 box on the left, as in YouTube's TV app.
  screenWithPanel: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  video: {
    flex: 1,
  },
  // Square corners on purpose: clipping the WebView to rounded corners stops the Chromecast from
  // handing the video straight to its display hardware, so the GPU redraws every video frame
  // (measured ~240 ms each: 270 of 285 frames dropped and a frozen app; 0 dropped when square).
  videoBesidePanel: {
    aspectRatio: 16 / 9,
    marginLeft: tvSpacing.screenHorizontal,
  },
  focusHolder: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
  },
  // Below the video like the control bar, since nothing may be drawn over YouTube's player.
  upNext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingVertical: tvSpacing.medium,
    backgroundColor: colors.background,
  },
  upNextTexts: {
    flex: 1,
    gap: 2,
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
