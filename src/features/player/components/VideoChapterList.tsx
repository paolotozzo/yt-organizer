import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { VideoChapter } from '@/features/player/videoChapters';
import { formatDuration } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type VideoChapterListProps = {
  chapters: readonly VideoChapter[];
  /** The chapter playing now, highlighted and kept in view; -1 for none. */
  currentChapterIndex: number;
  onChapterPress: (chapter: VideoChapter) => void;
};

const CHAPTER_CARD_WIDTH = 168;
const CHAPTER_CARD_GAP = spacing.small;
/** Leaves a sliver of the previous card showing, so it's clear the row scrolls back. */
const SCROLL_LEAD_IN = spacing.large;

/**
 * The video's chapters as a row of cards that scrolls sideways, below the video. The playing
 * chapter is highlighted and scrolled into view as playback moves on; tapping a card jumps there.
 */
export function VideoChapterList({
  chapters,
  currentChapterIndex,
  onChapterPress,
}: VideoChapterListProps) {
  const { t } = useTranslation();
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (currentChapterIndex < 0) {
      return;
    }

    scrollViewRef.current?.scrollTo({
      x: Math.max(0, currentChapterIndex * (CHAPTER_CARD_WIDTH + CHAPTER_CARD_GAP) - SCROLL_LEAD_IN),
      animated: true,
    });
  }, [currentChapterIndex]);

  if (chapters.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {t('player.chapters')}
      </Text>
      <ScrollView
        ref={scrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.row}
        contentContainerStyle={styles.rowContent}
      >
        {chapters.map((chapter, index) => (
          <ChapterCard
            key={chapter.startSeconds}
            chapter={chapter}
            isCurrent={index === currentChapterIndex}
            onPress={() => onChapterPress(chapter)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

type ChapterCardProps = {
  chapter: VideoChapter;
  isCurrent: boolean;
  onPress: () => void;
};

function ChapterCard({ chapter, isCurrent, onPress }: ChapterCardProps) {
  const { t } = useTranslation();
  const startTime = formatDuration(chapter.startSeconds);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('player.chapterAt', { title: chapter.title, time: startTime })}
      accessibilityHint={t('player.playsFromChapter')}
      accessibilityState={{ selected: isCurrent }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        isCurrent && styles.currentCard,
        pressed && styles.pressedCard,
      ]}
    >
      <Text style={styles.startTime}>{startTime}</Text>
      <Text style={styles.title} numberOfLines={2}>
        {chapter.title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.small,
  },
  heading: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  // Runs to the screen's edges, past the padding of the details around it.
  row: {
    marginHorizontal: -spacing.medium,
  },
  rowContent: {
    gap: CHAPTER_CARD_GAP,
    paddingHorizontal: spacing.medium,
  },
  card: {
    width: CHAPTER_CARD_WIDTH,
    gap: spacing.extraSmall,
    padding: spacing.small + spacing.extraSmall,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  currentCard: {
    borderColor: colors.accent,
    backgroundColor: colors.selectionBackground,
  },
  pressedCard: {
    opacity: 0.7,
  },
  startTime: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  title: {
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 19,
  },
});
