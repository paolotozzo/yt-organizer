import { memo, useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  useFocusTarget,
  type FocusTargetRef,
} from '@/features/player/components/tv/useFocusTarget';
import {
  useCurrentChapterIndex,
  type TvPlayerStatusStore,
} from '@/features/player/tvPlayerStatusStore';
import type { VideoChapter } from '@/features/player/videoChapters';
import { formatDuration } from '@/features/videos/videoFormatting';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { i18n } from '@/i18n/i18n';

type TvChapterRowProps = {
  /** Each time the strip shows, the row starts at the current chapter again. */
  isVisible: boolean;
  /** Tells which chapter is at the position shown; it is highlighted and scrolled into view. */
  statusStore: TvPlayerStatusStore;
  chapters: readonly VideoChapter[];
  onChapterSelect: (chapter: VideoChapter) => void;
  /** Where the focus goes when the remote presses up. */
  upTarget: number | undefined;
  /** Receives the current chapter's view, so the buttons above can send the focus down to it. */
  currentChapterRef: FocusTargetRef;
};

const CHAPTER_WIDTH = 200;
const CHAPTER_HEIGHT = 34;
const CHAPTER_GAP = tvSpacing.small;
/** Leaves part of the previous chapter showing, so it's clear the row scrolls back. */
const SCROLL_LEAD_IN = tvSpacing.large;

/**
 * The video's chapters in one line at the bottom of the TV control strip. Select jumps to a
 * chapter; left and right move along the row, which scrolls to the focused chapter. The focus
 * stays in the row at its ends and below it, and up returns to the buttons. The row renders
 * again when playback enters another chapter, not with every position the player reports.
 */
export function TvChapterRow({
  isVisible,
  statusStore,
  chapters,
  onChapterSelect,
  upTarget,
  currentChapterRef,
}: TvChapterRowProps) {
  const currentChapterIndex = useCurrentChapterIndex(statusStore, chapters);
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!isVisible) {
      return;
    }

    scrollViewRef.current?.scrollTo({
      x: Math.max(0, currentChapterIndex * (CHAPTER_WIDTH + CHAPTER_GAP) - SCROLL_LEAD_IN),
      animated: false,
    });
  }, [currentChapterIndex, isVisible]);

  return (
    <ScrollView
      ref={scrollViewRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      // Focus reaches the next item in one press even when it is fully off screen (see TvVideoRow).
      snapToAlignment="item"
      contentContainerStyle={styles.row}
    >
      {chapters.map((chapter, index) => (
        <TvChapterButton
          key={chapter.startSeconds}
          chapter={chapter}
          isCurrent={index === currentChapterIndex}
          isFirst={index === 0}
          isLast={index === chapters.length - 1}
          upTarget={upTarget}
          currentChapterRef={currentChapterRef}
          onSelect={onChapterSelect}
        />
      ))}
    </ScrollView>
  );
}

type TvChapterButtonProps = {
  chapter: VideoChapter;
  isCurrent: boolean;
  isFirst: boolean;
  isLast: boolean;
  upTarget: number | undefined;
  currentChapterRef: FocusTargetRef;
  onSelect: (chapter: VideoChapter) => void;
};

const TvChapterButton = memo(function TvChapterButton({
  chapter,
  isCurrent,
  isFirst,
  isLast,
  upTarget,
  currentChapterRef,
  onSelect,
}: TvChapterButtonProps) {
  const [ownTag, setOwnView] = useFocusTarget();
  const startTime = formatDuration(chapter.startSeconds);
  // Changes only when the chapter becomes or stops being the current one, so React hands the
  // view to the strip, or takes it back, exactly then.
  const setView = useCallback(
    (view: ComponentRef<typeof View> | null) => {
      setOwnView(view);
      if (isCurrent) {
        currentChapterRef(view);
      }
    },
    [currentChapterRef, isCurrent, setOwnView],
  );

  return (
    <Pressable
      ref={setView}
      nextFocusUp={upTarget}
      nextFocusDown={ownTag}
      nextFocusLeft={isFirst ? ownTag : undefined}
      nextFocusRight={isLast ? ownTag : undefined}
      accessibilityRole="button"
      accessibilityLabel={i18n.t('player.chapterAtTv', { title: chapter.title, time: startTime })}
      accessibilityState={{ selected: isCurrent }}
      onPress={() => onSelect(chapter)}
      style={({ focused }) => [
        styles.chapter,
        isCurrent && styles.currentChapter,
        focused && styles.focusedChapter,
      ]}
    >
      {({ focused }) => (
        <Text
          style={[styles.label, focused && styles.focusedLabel]}
          numberOfLines={1}
        >
          <Text style={[styles.startTime, focused && styles.focusedLabel]}>{startTime}</Text>
          {`  ${chapter.title}`}
        </Text>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    gap: CHAPTER_GAP,
    // Room for the focused chapter's zoom, which would otherwise be clipped by the row.
    paddingVertical: tvSpacing.small / 2,
    paddingHorizontal: tvSpacing.small / 2,
  },
  chapter: {
    width: CHAPTER_WIDTH,
    height: CHAPTER_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: tvSpacing.medium,
    borderRadius: CHAPTER_HEIGHT / 2,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  currentChapter: {
    borderColor: colors.accent,
  },
  focusedChapter: {
    backgroundColor: tvFocus.borderColor,
    transform: [{ scale: tvFocus.scale }],
  },
  label: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.body,
  },
  startTime: {
    color: colors.accent,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  focusedLabel: {
    color: colors.onAccent,
  },
});
