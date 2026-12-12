import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import type { TopicFolder } from '@/features/folders/folderLibrary';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { colors, spacing } from '@/theme/colors';

import type { TopicVideo } from '../topicFeed';
import { StackedThumbnail } from './StackedThumbnail';

type TopicRowProps = {
  folder: TopicFolder;
  channelCount: number;
  /** Its thumbnail stands for the topic; null while the topic has no suitable video. */
  coverVideo: TopicVideo | null;
  /** Uploads from the last week the user hasn't watched. */
  recentUnwatchedCount: number;
  now: number;
  onPress: (folderId: string) => void;
  onOpenMenu: (folderId: string) => void;
};

const THUMBNAIL_WIDTH = 168;

/**
 * A topic on the Topics tab: the thumbnail of its newest video stacked like a pile of
 * videos, its name, and how many channels and unwatched recent uploads it has.
 */
export const TopicRow = memo(function TopicRow({
  folder,
  channelCount,
  coverVideo,
  recentUnwatchedCount,
  now,
  onPress,
  onOpenMenu,
}: TopicRowProps) {
  const details = describeTopicDetails(channelCount, recentUnwatchedCount, coverVideo, now);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${folder.name}, ${details}`}
      accessibilityHint="Opens the newest videos of this topic"
      onPress={() => onPress(folder.id)}
      onLongPress={() => onOpenMenu(folder.id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <StackedThumbnail
        imageUrl={coverVideo?.thumbnailUrl ?? null}
        badgeIconName="folder-play-outline"
        width={THUMBNAIL_WIDTH}
      />
      <View style={styles.texts}>
        <View style={styles.nameRow}>
          {folder.isPinned ? (
            <MaterialCommunityIcons name="pin" size={16} color={colors.textSecondary} />
          ) : null}
          <Text style={styles.name} numberOfLines={2}>
            {folder.name}
          </Text>
        </View>
        <Text
          style={[styles.details, recentUnwatchedCount > 0 && styles.newDetails]}
          numberOfLines={2}
        >
          {details}
        </Text>
      </View>
      <IconButton
        iconName="dots-vertical"
        accessibilityLabel={`Options for ${folder.name}`}
        onPress={() => onOpenMenu(folder.id)}
      />
    </Pressable>
  );
});

/** "12 channels · 3 new this week", or "12 channels · 2 days ago" when nothing is new. */
function describeTopicDetails(
  channelCount: number,
  recentUnwatchedCount: number,
  coverVideo: TopicVideo | null,
  now: number,
): string {
  const channels = channelCount === 1 ? '1 channel' : `${channelCount} channels`;

  if (recentUnwatchedCount > 0) {
    return `${channels} · ${recentUnwatchedCount} new this week`;
  }

  return coverVideo ? `${channels} · ${formatTimeAgo(coverVideo.publishedAt, now)}` : channels;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingLeft: spacing.medium,
    paddingRight: spacing.extraSmall,
    paddingVertical: spacing.small,
  },
  // Fading instead of tinting the row keeps the gap between the stacked cards invisible.
  pressedRow: {
    opacity: 0.7,
  },
  texts: {
    flex: 1,
    gap: spacing.extraSmall,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
  },
  name: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  details: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  newDetails: {
    color: colors.accent,
  },
});
