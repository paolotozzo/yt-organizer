import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { memo, useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { TvFocusGuide, type TvFocusableView } from '@/components/tv/TvFocusGuide';
import { useTvFocusWhen } from '@/components/tv/useTvFocusWhen';
import { TvChapterRow } from '@/features/player/components/tv/TvChapterRow';
import { TvPlayerProgressBar } from '@/features/player/components/tv/TvPlayerProgressBar';
import {
  useFocusTarget,
  type FocusTargetRef,
} from '@/features/player/components/tv/useFocusTarget';
import {
  formatPlaybackRate,
  getPlaybackRate,
  NORMAL_PLAYBACK_RATE,
} from '@/features/player/playbackRate';
import {
  useCurrentChapterIndex,
  useTvPlayerStatus,
  type TvPlayerStatusStore,
} from '@/features/player/tvPlayerStatusStore';
import type { VideoChapter } from '@/features/player/videoChapters';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { formatCompactCount } from '@/features/videos/videoFormatting';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { i18n } from '@/i18n/i18n';

type TvPlayerControlStripProps = {
  video: QueuedVideo;
  now: number;
  /** False hides the strip, which then takes no room and no focus, but stays built and laid out. */
  isVisible: boolean;
  /** The player's status and seek target, which the parts that show them follow on their own. */
  statusStore: TvPlayerStatusStore;
  onProgressBarFocusChange: (isFocused: boolean) => void;
  onTogglePlayback: () => void;
  onPrevious: (() => void) | null;
  onNext: (() => void) | null;
  onSave: () => void;
  onShowDescription: () => void;
  onShowSettings: () => void;
  onShare: () => void;
  onOpenInYoutube: () => void;
  /** The video's chapters; empty when it has none, which leaves out the chapter row and marks. */
  chapters: readonly VideoChapter[];
  onChapterSelect: (chapter: VideoChapter) => void;
};

/**
 * The TV player's controls, below the video: what's playing, a progress bar that left and right
 * move along (hold to go faster), and three groups of buttons: playback on the left, what to do
 * with the video in the middle (save it, read its description, change the player's settings), and
 * taking it elsewhere on the right (share it, open it in the YouTube app). A video with chapters
 * also shows the chapter at the shown position beside its title, marks where chapters start on
 * the progress bar, and lists the chapters in a row below the buttons. The strip sits below the
 * video, never over it, since YouTube doesn't allow drawing over its embedded player.
 *
 * The remote's moves are set explicitly: from the progress bar, down goes to play/pause, and left,
 * right and up stay on it (they seek or do nothing); from the buttons, up returns to the bar and
 * down goes to the current chapter; from the chapters, up goes to play/pause.
 * Left to Android's own search, the focus sometimes skipped a press or left the strip.
 *
 * The strip is built once per video and only hidden in between. Building it on each show
 * (about 120 components and 64 native views) took the Chromecast long enough for the video to
 * skip 3 or 4 frames. While hidden it stays laid out where it will show, transparent and out of
 * the focus's reach, so that showing it changes two views and not all of them: hidden with
 * `display: 'none'`, Android measured and drew every text again on each show, which froze the
 * video for up to 0.4 s. For the same reason the strip is memoized and its parts follow the
 * player's status themselves: give it stable handlers, or it renders whenever the player screen
 * does. Each time it shows, the focus starts on the progress bar.
 */
export const TvPlayerControlStrip = memo(function TvPlayerControlStrip({
  video,
  now,
  isVisible,
  statusStore,
  onProgressBarFocusChange,
  onTogglePlayback,
  onPrevious,
  onNext,
  onSave,
  onShowDescription,
  onShowSettings,
  onShare,
  onOpenInYoutube,
  chapters,
  onChapterSelect,
}: TvPlayerControlStripProps) {
  const [progressBarTag, setProgressBarTarget] = useFocusTarget();
  const [playButtonTag, setPlayButtonView] = useFocusTarget();
  const [currentChapterTag, setCurrentChapterView] = useFocusTarget();
  const progressBarRef = useRef<TvFocusableView | null>(null);
  const progressBarFocus = useTvFocusWhen(progressBarRef, isVisible);

  const setProgressBarView = useCallback<FocusTargetRef>(
    (view) => {
      progressBarRef.current = view;
      setProgressBarTarget(view);
    },
    [setProgressBarTarget],
  );
  const handleProgressBarFocus = useCallback(() => {
    progressBarFocus.onFocus();
    onProgressBarFocusChange(true);
  }, [onProgressBarFocusChange, progressBarFocus]);
  const handleProgressBarBlur = useCallback(() => {
    progressBarFocus.onBlur();
    onProgressBarFocusChange(false);
  }, [onProgressBarFocusChange, progressBarFocus]);

  return (
    <TvFocusGuide
      autoFocus
      focusable={isVisible}
      accessibilityElementsHidden={!isVisible}
      importantForAccessibility={isVisible ? 'auto' : 'no-hide-descendants'}
      style={[styles.strip, !isVisible && styles.hiddenStrip]}
    >
      <View style={styles.heading}>
        <Text style={styles.title} numberOfLines={1}>
          {video.title}
        </Text>
        <CurrentChapterTitle statusStore={statusStore} chapters={chapters} />
        <Text style={styles.details} numberOfLines={1}>
          {describeVideo(video, now)}
        </Text>
      </View>

      <TvPlayerProgressBar
        ref={setProgressBarView}
        statusStore={statusStore}
        listedDurationSeconds={video.durationSeconds}
        chapters={chapters}
        ownTag={progressBarTag}
        downTarget={playButtonTag}
        onFocus={handleProgressBarFocus}
        onBlur={handleProgressBarBlur}
        onPress={onTogglePlayback}
      />

      <View style={styles.buttons}>
        <View style={styles.buttonGroup}>
          <ControlButton
            iconName="skip-previous"
            label={i18n.t('player.previousVideo')}
            onPress={onPrevious}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
          />
          <PlayPauseButton
            ref={setPlayButtonView}
            statusStore={statusStore}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
            onPress={onTogglePlayback}
          />
          <ControlButton
            iconName="skip-next"
            label={i18n.t('player.nextVideo')}
            onPress={onNext}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
          />
        </View>
        <View style={styles.buttonGroup}>
          <ControlButton
            iconName="playlist-plus"
            label={i18n.t('player.saveLabel')}
            caption={i18n.t('videos.saveTo')}
            onPress={onSave}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
          />
          <ControlButton
            iconName="text-box-outline"
            label={i18n.t('player.showDescription')}
            caption={i18n.t('player.description')}
            onPress={onShowDescription}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
          />
          <SettingsButton
            statusStore={statusStore}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
            onPress={onShowSettings}
          />
        </View>
        <View style={styles.buttonGroup}>
          <ControlButton
            iconName="share-variant-outline"
            label={i18n.t('player.shareLabel')}
            caption={i18n.t('player.share')}
            onPress={onShare}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
          />
          <ControlButton
            iconName="open-in-new"
            label={i18n.t('player.openInYoutubeApp')}
            caption={i18n.t('player.youtube')}
            onPress={onOpenInYoutube}
            upTarget={progressBarTag}
            downTarget={currentChapterTag}
          />
        </View>
      </View>

      {chapters.length > 0 ? (
        <TvChapterRow
          isVisible={isVisible}
          statusStore={statusStore}
          chapters={chapters}
          onChapterSelect={onChapterSelect}
          upTarget={playButtonTag}
          currentChapterRef={setCurrentChapterView}
        />
      ) : null}
    </TvFocusGuide>
  );
});

/** The title of the chapter at the shown position, beside the video's title. */
function CurrentChapterTitle({
  statusStore,
  chapters,
}: {
  statusStore: TvPlayerStatusStore;
  chapters: readonly VideoChapter[];
}) {
  const currentChapter = chapters[useCurrentChapterIndex(statusStore, chapters)];

  if (!currentChapter) {
    return null;
  }

  return (
    <Text style={styles.chapterTitle} numberOfLines={1}>
      {currentChapter.title}
    </Text>
  );
}

type StatusButtonProps = Pick<ControlButtonProps, 'upTarget' | 'downTarget' | 'ref'> & {
  statusStore: TvPlayerStatusStore;
  onPress: () => void;
};

/** Pauses or resumes; it shows what a press will do. Playing is assumed until the player says. */
function PlayPauseButton({ statusStore, ...buttonProps }: StatusButtonProps) {
  const isPlaying = useTvPlayerStatus(statusStore, (snapshot) => snapshot.status?.isPlaying ?? true);

  return (
    <ControlButton
      {...buttonProps}
      iconName={isPlaying ? 'pause' : 'play'}
      label={isPlaying ? i18n.t('player.pause') : i18n.t('player.play')}
    />
  );
}

/** Opens the player's settings; a speed other than normal shows on it. */
function SettingsButton({ statusStore, ...buttonProps }: StatusButtonProps) {
  const playbackRate = useTvPlayerStatus(statusStore, getPlaybackRate);

  return (
    <ControlButton
      {...buttonProps}
      iconName="cog-outline"
      label={i18n.t('player.settingsLabel', { speed: formatPlaybackRate(playbackRate) })}
      caption={
        playbackRate === NORMAL_PLAYBACK_RATE
          ? i18n.t('player.settings')
          : formatPlaybackRate(playbackRate)
      }
    />
  );
}

type ControlButtonProps = {
  iconName: IconName;
  label: string;
  /** Short text beside the icon. */
  caption?: string;
  /** Null shows the button disabled, e.g. "Next" on the last video of the list. */
  onPress: (() => void) | null;
  /** Where the focus goes when the remote presses up. */
  upTarget: number | undefined;
  /** Where the focus goes when the remote presses down, e.g. the current chapter. */
  downTarget: number | undefined;
  ref?: FocusTargetRef;
};

const ControlButton = memo(function ControlButton({
  iconName,
  label,
  caption,
  onPress,
  upTarget,
  downTarget,
  ref,
}: ControlButtonProps) {
  const isDisabled = onPress === null;

  return (
    <Pressable
      ref={ref}
      nextFocusUp={upTarget}
      nextFocusDown={downTarget}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      focusable={!isDisabled}
      onPress={onPress ?? undefined}
      style={({ focused }) => [
        styles.button,
        caption ? styles.buttonWithCaption : null,
        focused && styles.focusedButton,
        isDisabled && styles.disabledButton,
      ]}
    >
      {({ focused }) => {
        const contentColor = focused ? colors.onAccent : colors.textPrimary;

        return (
          <>
            <MaterialCommunityIcons name={iconName} size={22} color={contentColor} />
            {caption ? (
              <Text style={[styles.buttonCaption, { color: contentColor }]}>{caption}</Text>
            ) : null}
          </>
        );
      }}
    </Pressable>
  );
});

/** "Channel · 12K views · 3 days ago", leaving out what isn't known. */
function describeVideo(video: QueuedVideo, now: number): string {
  return [
    video.channelTitle,
    video.viewCount !== null
      ? i18n.t('player.statistics.views', {
          count: video.viewCount,
          formattedCount: formatCompactCount(video.viewCount),
        })
      : null,
    formatTimeAgo(video.publishedAt, now),
  ]
    .filter(Boolean)
    .join(' · ');
}

const BUTTON_SIZE = 40;

const styles = StyleSheet.create({
  strip: {
    gap: tvSpacing.small,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingTop: tvSpacing.medium,
    paddingBottom: tvSpacing.screenVertical,
    backgroundColor: colors.background,
  },
  // Out of the layout, over the bottom of the video, where nothing of it is drawn. Its size and
  // place are the ones it has when shown, so showing it lays out nothing but the video above.
  hiddenStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: tvSpacing.medium,
  },
  title: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '800',
  },
  // Keeps up to a third of the line, while a long video title gives way.
  chapterTitle: {
    flexShrink: 0,
    maxWidth: '33%',
    color: colors.accent,
    fontSize: tvFontSizes.body,
    fontWeight: '700',
  },
  details: {
    flexShrink: 0,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  buttonGroup: {
    flexDirection: 'row',
    gap: tvSpacing.small + 4,
  },
  button: {
    minWidth: BUTTON_SIZE,
    height: BUTTON_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tvSpacing.small / 2,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: colors.surface,
  },
  buttonWithCaption: {
    paddingHorizontal: tvSpacing.medium,
  },
  focusedButton: {
    backgroundColor: tvFocus.borderColor,
    transform: [{ scale: tvFocus.scale }],
  },
  disabledButton: {
    opacity: 0.35,
  },
  buttonCaption: {
    fontSize: tvFontSizes.body,
    fontWeight: '700',
  },
});
