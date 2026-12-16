import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { formatDuration } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';

import { WatchProgressBar } from './WatchProgressBar';
import { useTranslation } from 'react-i18next';

type UpNextListProps = {
  videos: QueuedVideo[];
  onVideoPress: (video: QueuedVideo) => void;
};

const THUMBNAIL_WIDTH = 128;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

/** The next videos of the list the current one was opened from, as compact rows. */
export function UpNextList({ videos, onVideoPress }: UpNextListProps) {
  const { t } = useTranslation();
  if (videos.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {t('player.upNext')}
      </Text>
      {videos.map((video) => (
        <UpNextRow key={video.videoId} video={video} onPress={() => onVideoPress(video)} />
      ))}
    </View>
  );
}

function UpNextRow({ video, onPress }: { video: QueuedVideo; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={video.title}
      accessibilityHint={t('player.playsThisVideo')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <View style={styles.thumbnailContainer}>
        {video.thumbnailUrl ? (
          <Image
            source={{ uri: video.thumbnailUrl }}
            style={styles.thumbnail}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : null}
        <WatchProgressBar videoId={video.videoId} />
      </View>
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={2}>
          {video.title}
        </Text>
        <Text style={styles.metadata} numberOfLines={1}>
          {video.durationSeconds !== null
            ? `${video.channelTitle}  ·  ${formatDuration(video.durationSeconds)}`
            : video.channelTitle}
        </Text>
      </View>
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
    marginBottom: spacing.extraSmall,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.medium,
    paddingVertical: spacing.extraSmall,
    borderRadius: 8,
  },
  pressedRow: {
    opacity: 0.7,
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
    gap: spacing.extraSmall,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  metadata: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});
