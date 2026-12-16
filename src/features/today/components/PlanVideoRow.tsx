import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';

import type { PlanItem } from '../dailyPlan';
import { i18n } from '@/i18n/i18n';


type PlanVideoRowProps = {
  item: PlanItem;
  /** Position in the plan, from 1. */
  rank: number;
  channelTitle: string;
  topicName: string | null;
  onPress: (item: PlanItem) => void;
  /** Takes the video out of the queue ("Not for me"). */
  onRemove: (item: PlanItem) => void;
};

const THUMBNAIL_WIDTH = 128;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

/**
 * One planned video: its position and topic, title, channel and length, and a button to take
 * it out of the queue.
 */
export const PlanVideoRow = memo(function PlanVideoRow({
  item,
  rank,
  channelTitle,
  topicName,
  onPress,
  onRemove,
}: PlanVideoRowProps) {
  const { video } = item;
  const estimatePrefix = item.isDurationEstimated ? '~' : '';
  const lengthLabel = `${estimatePrefix}${formatMinutes(item.durationSeconds)}`;
  const details = [channelTitle, lengthLabel].filter(Boolean).join(' · ');
  const positionLabel = [String(rank).padStart(2, '0'), topicName?.toUpperCase()]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${video.title}. ${[topicName, details].filter(Boolean).join(', ')}`}
      accessibilityHint={i18n.t('videos.playHint')}
      onPress={() => onPress(item)}
      style={({ pressed }) => [
        styles.row,
        item.isWatched && styles.watchedRow,
        pressed && styles.pressedRow,
      ]}
    >
      <View style={styles.thumbnailContainer}>
        {video.thumbnailUrl ? (
          <Image
            source={{ uri: video.thumbnailUrl }}
            style={styles.thumbnail}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={video.videoId}
          />
        ) : null}
        <WatchProgressBar videoId={video.videoId} />
      </View>

      <View style={styles.texts}>
        <View style={styles.reasonLine}>
          {item.isWatched ? (
            <MaterialCommunityIcons name="check-circle" size={14} color={colors.accent} />
          ) : null}
          <Text style={styles.reason} numberOfLines={1}>
            {positionLabel}
          </Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {video.title}
        </Text>
        <Text style={styles.details} numberOfLines={1}>
          {details}
        </Text>
      </View>

      <IconButton
        iconName="close"
        accessibilityLabel={i18n.t('today.notForMe', { title: video.title })}
        onPress={() => onRemove(item)}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.medium,
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
  },
  watchedRow: {
    opacity: 0.55,
  },
  pressedRow: {
    backgroundColor: colors.surface,
  },
  thumbnailContainer: {
    width: THUMBNAIL_WIDTH,
    aspectRatio: THUMBNAIL_ASPECT_RATIO,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  reasonLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
  },
  reason: {
    flexShrink: 1,
    color: colors.accent,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  details: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});
