import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import type { PlayerStatus } from '@/features/player/components/EmbeddedYoutubePlayer';
import { TvChapterRow } from '@/features/player/components/tv/TvChapterRow';
import {
  useFocusTarget,
  type FocusTargetRef,
} from '@/features/player/components/tv/useFocusTarget';
import { findCurrentChapterIndex, type VideoChapter } from '@/features/player/videoChapters';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { formatCompactCount, formatDuration } from '@/features/videos/videoFormatting';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvPlayerControlStripProps = {
  video: QueuedVideo;
  now: number;
  /** Null until the player first reports its position. */
  status: PlayerStatus | null;
  /** While seeking with left and right, the position the video will jump to. */
  scrubTargetSeconds: number | null;
  onProgressBarFocusChange: (isFocused: boolean) => void;
  onTogglePlayback: () => void;
  onPrevious: (() => void) | null;
  onNext: (() => void) | null;
  onCyclePlaybackRate: () => void;
  onOpenInYoutube: () => void;
  onShowDescription: () => void;
  /** The video's chapters; empty when it has none, which leaves out the chapter row and marks. */
  chapters: readonly VideoChapter[];
  onChapterSelect: (chapter: VideoChapter) => void;
};

/**
 * The TV player's controls, below the video: what's playing, a progress bar that left and right
 * move along (hold to go faster), and buttons for the previous and next video of the list,
 * play/pause, playback speed, opening the video in the YouTube app and its description panel. A video with chapters also
 * shows the chapter at the shown position beside its title, marks where chapters start on the
 * progress bar, and lists the chapters in a row below the buttons. The strip sits below the
 * video, never over it, since YouTube doesn't allow drawing over its embedded player.
 *
 * The remote's moves are set explicitly: from the progress bar, down goes to play/pause, and left,
 * right and up stay on it (they seek or do nothing); from the buttons, up returns to the bar and
 * down goes to the current chapter; from the chapters, up goes to play/pause.
 * Left to Android's own search, the focus sometimes skipped a press or left the strip.
 */
export function TvPlayerControlStrip({
  video,
  now,
  status,
  scrubTargetSeconds,
  onProgressBarFocusChange,
  onTogglePlayback,
  onPrevious,
  onNext,
  onCyclePlaybackRate,
  onOpenInYoutube,
  onShowDescription,
  chapters,
  onChapterSelect,
}: TvPlayerControlStripProps) {
  const durationSeconds = status?.durationSeconds ?? video.durationSeconds ?? 0;
  const shownSeconds = scrubTargetSeconds ?? status?.positionSeconds ?? 0;
  const playedPercent =
    durationSeconds > 0 ? `${Math.min(100, (shownSeconds / durationSeconds) * 100)}%` : '0%';
  const isPlaying = status?.isPlaying ?? true;
  const playbackRate = status?.playbackRate ?? 1;
  const isSeeking = scrubTargetSeconds !== null;
  const [progressBarTag, setProgressBarView] = useFocusTarget();
  const [playButtonTag, setPlayButtonView] = useFocusTarget();
  const [currentChapterTag, setCurrentChapterView] = useFocusTarget();
  const currentChapterIndex = findCurrentChapterIndex(chapters, shownSeconds);
  const currentChapter = chapters[currentChapterIndex] ?? null;

  return (
    <View style={styles.strip}>
      <View style={styles.heading}>
        <Text style={styles.title} numberOfLines={1}>
          {video.title}
        </Text>
        {currentChapter ? (
          <Text style={styles.chapterTitle} numberOfLines={1}>
            {currentChapter.title}
          </Text>
        ) : null}
        <Text style={styles.details} numberOfLines={1}>
          {describeVideo(video, now)}
        </Text>
      </View>

      <Pressable
        ref={setProgressBarView}
        nextFocusDown={playButtonTag}
        nextFocusUp={progressBarTag}
        nextFocusLeft={progressBarTag}
        nextFocusRight={progressBarTag}
        accessibilityRole="adjustable"
        accessibilityLabel={`${formatDuration(shownSeconds)} of ${formatDuration(durationSeconds)}`}
        accessibilityHint="Left and right seek; hold to seek faster"
        hasTVPreferredFocus
        onFocus={() => onProgressBarFocusChange(true)}
        onBlur={() => onProgressBarFocusChange(false)}
        onPress={onTogglePlayback}
        style={styles.progressBar}
      >
        {({ focused }) => (
          <>
            <Text style={[styles.time, isSeeking && styles.seekingTime]}>
              {formatDuration(shownSeconds)}
            </Text>
            <View style={[styles.track, focused && styles.focusedTrack]}>
              <View style={[styles.played, { width: playedPercent }]} />
              <ChapterMarks chapters={chapters} durationSeconds={durationSeconds} />
              {focused ? <View style={[styles.thumb, { left: playedPercent }]} /> : null}
            </View>
            <Text style={styles.time}>{formatDuration(durationSeconds)}</Text>
          </>
        )}
      </Pressable>

      <View style={styles.buttons}>
        <ControlButton
          iconName="skip-previous"
          label="Previous video"
          onPress={onPrevious}
          upTarget={progressBarTag}
          downTarget={currentChapterTag}
        />
        <ControlButton
          ref={setPlayButtonView}
          upTarget={progressBarTag}
          downTarget={currentChapterTag}
          iconName={isPlaying ? 'pause' : 'play'}
          label={isPlaying ? 'Pause' : 'Play'}
          onPress={onTogglePlayback}
        />
        <ControlButton
          iconName="skip-next"
          label="Next video"
          onPress={onNext}
          upTarget={progressBarTag}
          downTarget={currentChapterTag}
        />
        <ControlButton
          upTarget={progressBarTag}
          downTarget={currentChapterTag}
          iconName="speedometer"
          label={`Speed ${formatPlaybackRate(playbackRate)}`}
          caption={formatPlaybackRate(playbackRate)}
          onPress={onCyclePlaybackRate}
        />
        <ControlButton
          upTarget={progressBarTag}
          downTarget={currentChapterTag}
          iconName="open-in-new"
          label="Open in the YouTube app"
          caption="YouTube"
          onPress={onOpenInYoutube}
        />
        <ControlButton
          upTarget={progressBarTag}
          downTarget={currentChapterTag}
          iconName="text-box-outline"
          label="Show the description"
          caption="Description"
          onPress={onShowDescription}
        />
      </View>

      {chapters.length > 0 ? (
        <TvChapterRow
          chapters={chapters}
          currentChapterIndex={currentChapterIndex}
          onChapterSelect={onChapterSelect}
          upTarget={playButtonTag}
          currentChapterRef={setCurrentChapterView}
        />
      ) : null}
    </View>
  );
}

/** Thin gaps in the progress bar where each chapter after the first begins. */
function ChapterMarks({
  chapters,
  durationSeconds,
}: {
  chapters: readonly VideoChapter[];
  durationSeconds: number;
}) {
  if (durationSeconds <= 0) {
    return null;
  }

  return chapters
    .slice(1)
    .filter((chapter) => chapter.startSeconds < durationSeconds)
    .map((chapter) => (
      <View
        key={chapter.startSeconds}
        style={[styles.chapterMark, { left: `${(chapter.startSeconds / durationSeconds) * 100}%` }]}
      />
    ));
}

type ControlButtonProps = {
  iconName: IconName;
  label: string;
  /** Short text beside the icon, e.g. the current speed. */
  caption?: string;
  /** Null shows the button disabled, e.g. "Next" on the last video of the list. */
  onPress: (() => void) | null;
  /** Where the focus goes when the remote presses up. */
  upTarget: number | undefined;
  /** Where the focus goes when the remote presses down, e.g. the current chapter. */
  downTarget: number | undefined;
  ref?: FocusTargetRef;
};

function ControlButton({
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
}

/** "Channel · 12K views · 3 days ago", leaving out what isn't known. */
function describeVideo(video: QueuedVideo, now: number): string {
  return [
    video.channelTitle,
    video.viewCount !== null ? `${formatCompactCount(video.viewCount)} views` : null,
    formatTimeAgo(video.publishedAt, now),
  ]
    .filter(Boolean)
    .join(' · ');
}

function formatPlaybackRate(rate: number): string {
  return `${rate}x`;
}

const TRACK_HEIGHT = 4;
const FOCUSED_TRACK_HEIGHT = 6;
const THUMB_SIZE = 14;
const CHAPTER_MARK_WIDTH = 3;
const BUTTON_SIZE = 40;

const styles = StyleSheet.create({
  strip: {
    gap: tvSpacing.small,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingTop: tvSpacing.medium,
    paddingBottom: tvSpacing.screenVertical,
    backgroundColor: colors.background,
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
  progressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
    paddingVertical: tvSpacing.small,
  },
  time: {
    minWidth: 56,
    color: colors.textPrimary,
    fontSize: tvFontSizes.body,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  seekingTime: {
    color: colors.accent,
    fontWeight: '700',
  },
  track: {
    flex: 1,
    height: TRACK_HEIGHT,
    justifyContent: 'center',
    borderRadius: TRACK_HEIGHT,
    backgroundColor: colors.surfaceBorder,
  },
  focusedTrack: {
    height: FOCUSED_TRACK_HEIGHT,
  },
  played: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: FOCUSED_TRACK_HEIGHT,
    backgroundColor: colors.accent,
  },
  chapterMark: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: CHAPTER_MARK_WIDTH,
    marginLeft: -CHAPTER_MARK_WIDTH / 2,
    backgroundColor: colors.background,
  },
  thumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    marginLeft: -THUMB_SIZE / 2,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: colors.accent,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: tvSpacing.medium,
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
