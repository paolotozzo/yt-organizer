import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import type { UnfinishedVideo } from '@/features/player/watchProgress';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';

type UnfinishedVideoRowProps = {
  unfinishedVideo: UnfinishedVideo;
  onPress: (unfinishedVideo: UnfinishedVideo) => void;
  onRemove: (unfinishedVideo: UnfinishedVideo) => void;
};

const THUMBNAIL_WIDTH = 128;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

/**
 * A started video: thumbnail with how far the user got, title, channel and time left, and a
 * button to take it off the list.
 */
export const UnfinishedVideoRow = memo(function UnfinishedVideoRow({
  unfinishedVideo,
  onPress,
  onRemove,
}: UnfinishedVideoRowProps) {
  const { video, progress } = unfinishedVideo;
  const remainingSeconds = Math.max(0, progress.durationSeconds - progress.positionSeconds);
  const details = [video.channelTitle, `${formatMinutes(remainingSeconds)} left`]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${video.title}. ${details}`}
      accessibilityHint="Continues the video where you left it"
      onPress={() => onPress(unfinishedVideo)}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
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
        <Text style={styles.title} numberOfLines={2}>
          {video.title}
        </Text>
        <Text style={styles.details} numberOfLines={1}>
          {details}
        </Text>
      </View>

      <IconButton
        iconName="close"
        accessibilityLabel={`Remove ${video.title} from Continue watching`}
        onPress={() => onRemove(unfinishedVideo)}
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
    gap: spacing.extraSmall,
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
