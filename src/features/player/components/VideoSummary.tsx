import { StyleSheet, Text, View } from 'react-native';

import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { formatCompactCount } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';

type VideoSummaryProps = {
  video: QueuedVideo;
  now: number;
};

/** The title, then views, likes, comments and age on one line, as YouTube reported them. */
export function VideoSummary({ video, now }: VideoSummaryProps) {
  return (
    <View style={styles.summary}>
      <Text style={styles.title} selectable>
        {video.title}
      </Text>
      <Text style={styles.statistics}>{describeStatistics(video, now)}</Text>
    </View>
  );
}

/** "12K views  ·  340 likes  ·  3 days ago", leaving out counts YouTube hides. */
export function describeStatistics(video: QueuedVideo, now: number): string {
  const parts = [
    formatCountLabel(video.viewCount, 'view'),
    formatCountLabel(video.likeCount, 'like'),
    formatCountLabel(video.commentCount, 'comment'),
    formatTimeAgo(video.publishedAt, now),
  ];

  return parts.filter((part): part is string => part !== null).join('  ·  ');
}

/** Hidden or not yet loaded counts are left out rather than shown as zero. */
function formatCountLabel(count: number | null | undefined, noun: string): string | null {
  if (count === null || count === undefined) {
    return null;
  }

  return `${formatCompactCount(count)} ${count === 1 ? noun : `${noun}s`}`;
}

const styles = StyleSheet.create({
  summary: {
    gap: spacing.small,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
  },
  statistics: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});
