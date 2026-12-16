import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { FocusTargetRef } from '@/features/player/components/tv/useFocusTarget';
import {
  getShownSeconds,
  useTvPlayerStatus,
  type TvPlayerStatusStore,
} from '@/features/player/tvPlayerStatusStore';
import type { VideoChapter } from '@/features/player/videoChapters';
import { formatDuration } from '@/features/videos/videoFormatting';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { i18n } from '@/i18n/i18n';

type TvPlayerProgressBarProps = {
  statusStore: TvPlayerStatusStore;
  /** The video's length as YouTube lists it, shown until the player reports its own. */
  listedDurationSeconds: number | null;
  /** Where chapters start, marked on the bar; empty for a video without chapters. */
  chapters: readonly VideoChapter[];
  /** The bar's own native tag: left, right and up keep the focus on it (they seek or do nothing). */
  ownTag: number | undefined;
  /** Where the focus goes when the remote presses down. */
  downTarget: number | undefined;
  onFocus: () => void;
  onBlur: () => void;
  onPress: () => void;
  ref?: FocusTargetRef;
};

/**
 * The TV control strip's progress bar, with the position and the length beside it. Left and
 * right seek while it has the focus. It is the one part of the strip that follows the position
 * the player reports every second, so only it renders that often.
 */
export function TvPlayerProgressBar({
  statusStore,
  listedDurationSeconds,
  chapters,
  ownTag,
  downTarget,
  onFocus,
  onBlur,
  onPress,
  ref,
}: TvPlayerProgressBarProps) {
  const shownSeconds = useTvPlayerStatus(statusStore, getShownSeconds);
  const isSeeking = useTvPlayerStatus(
    statusStore,
    (snapshot) => snapshot.scrubTargetSeconds !== null,
  );
  const durationSeconds =
    useTvPlayerStatus(statusStore, (snapshot) => snapshot.status?.durationSeconds) ??
    listedDurationSeconds ??
    0;
  const playedPercent =
    durationSeconds > 0 ? `${Math.min(100, (shownSeconds / durationSeconds) * 100)}%` : '0%';

  return (
    <Pressable
      ref={ref}
      nextFocusDown={downTarget}
      nextFocusUp={ownTag}
      nextFocusLeft={ownTag}
      nextFocusRight={ownTag}
      accessibilityRole="adjustable"
      accessibilityLabel={i18n.t('player.positionOfDuration', {
        position: formatDuration(shownSeconds),
        duration: formatDuration(durationSeconds),
      })}
      accessibilityHint={i18n.t('player.seekHint')}
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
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
  );
}

/** Thin gaps in the progress bar where each chapter after the first begins. */
const ChapterMarks = memo(function ChapterMarks({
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
});

const TRACK_HEIGHT = 4;
const FOCUSED_TRACK_HEIGHT = 6;
const THUMB_SIZE = 14;
const CHAPTER_MARK_WIDTH = 3;

const styles = StyleSheet.create({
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
});
