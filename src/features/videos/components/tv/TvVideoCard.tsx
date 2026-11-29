import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { formatDuration } from '@/features/videos/videoFormatting';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

export const TV_VIDEO_CARD_WIDTH = 208;
const THUMBNAIL_HEIGHT = (TV_VIDEO_CARD_WIDTH * 9) / 16;

/**
 * YouTube's 320 x 180 thumbnail, which matches the card on a 1080p TV. The feeds give the
 * 480 x 360 one, which takes twice the memory once decoded, and a Chromecast has little to spare.
 */
function buildTvThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
}

type TvVideoCardProps = {
  video: QueuedVideo;
  now: number;
  onPress: (videoId: string) => void;
  hasTVPreferredFocus?: boolean;
};

/** A video in a TV row: its thumbnail, outlined and zoomed when focused, with title and channel. */
export const TvVideoCard = memo(function TvVideoCard({
  video,
  now,
  onPress,
  hasTVPreferredFocus,
}: TvVideoCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${video.title}, ${video.channelTitle}`}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={() => onPress(video.videoId)}
      style={styles.card}
    >
      {({ focused }) => (
        <>
          <View style={[styles.thumbnail, focused && styles.focusedThumbnail]}>
            <Image
              source={buildTvThumbnailUrl(video.videoId)}
              recyclingKey={video.videoId}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
            {video.durationSeconds ? (
              <Text style={styles.duration}>{formatDuration(video.durationSeconds)}</Text>
            ) : null}
            <WatchProgressBar videoId={video.videoId} />
          </View>
          <Text style={[styles.title, focused && styles.focusedTitle]} numberOfLines={2}>
            {video.title}
          </Text>
          <Text style={styles.details} numberOfLines={1}>
            {video.channelTitle} · {formatTimeAgo(video.publishedAt, now)}
          </Text>
        </>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    width: TV_VIDEO_CARD_WIDTH,
    gap: tvSpacing.small / 2,
  },
  thumbnail: {
    height: THUMBNAIL_HEIGHT,
    borderRadius: 10,
    borderWidth: tvFocus.borderWidth,
    borderColor: 'transparent',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  focusedThumbnail: {
    borderColor: tvFocus.borderColor,
    transform: [{ scale: tvFocus.scale }],
  },
  duration: {
    position: 'absolute',
    right: tvSpacing.small / 2,
    bottom: tvSpacing.small / 2,
    paddingHorizontal: 4,
    borderRadius: 4,
    overflow: 'hidden',
    color: colors.onMedia,
    backgroundColor: colors.mediaOverlay,
    fontSize: tvFontSizes.caption,
    fontWeight: '600',
  },
  title: {
    marginTop: tvSpacing.small / 2,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    fontWeight: '600',
    lineHeight: 19,
  },
  focusedTitle: {
    color: colors.textPrimary,
  },
  details: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.caption,
  },
});
