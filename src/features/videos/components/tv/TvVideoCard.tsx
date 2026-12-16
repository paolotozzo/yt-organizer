import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { formatDuration } from '@/features/videos/videoFormatting';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { i18n } from '@/i18n/i18n';

export const TV_VIDEO_CARD_WIDTH = 208;
/**
 * YouTube's 320 x 180 thumbnail, which matches the card on a 1080p TV. The feeds give the
 * 480 x 360 one, which takes twice the memory once decoded, and a Chromecast has little to spare.
 */
export function buildTvThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
}

type TvVideoCardProps = {
  video: QueuedVideo;
  now: number;
  onPress: (videoId: string) => void;
  hasTVPreferredFocus?: boolean;
  /** Off where every video is from the same channel, which the screen already names. */
  showsChannelTitle?: boolean;
  /** Called with the card's view, e.g. to make it a focus destination. */
  viewRef?: React.Ref<TvFocusableView>;
  /** The card's width in a grid, which sizes its columns to the screen; rows use the default. */
  width?: number;
  /** Marked "New" on its thumbnail, e.g. an upload that arrived since the person last looked. */
  isNew?: boolean;
};

/** A video in a TV row: its thumbnail, outlined and zoomed when focused, with title and channel. */
export const TvVideoCard = memo(function TvVideoCard({
  video,
  now,
  onPress,
  hasTVPreferredFocus,
  showsChannelTitle = true,
  viewRef,
  width = TV_VIDEO_CARD_WIDTH,
  isNew = false,
}: TvVideoCardProps) {
  const timeAgo = formatTimeAgo(video.publishedAt, now);

  return (
    <Pressable
      ref={viewRef}
      accessibilityRole="button"
      accessibilityLabel={
        isNew
          ? i18n.t('videos.newVideoLabel', { title: video.title, channel: video.channelTitle })
          : `${video.title}, ${video.channelTitle}`
      }
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={() => onPress(video.videoId)}
      style={[styles.card, { width }]}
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
            {isNew ? <Text style={styles.newBadge}>{i18n.t('videos.newBadge')}</Text> : null}
          </View>
          <Text style={[styles.title, focused && styles.focusedTitle]} numberOfLines={2}>
            {video.title}
          </Text>
          <Text style={styles.details} numberOfLines={1}>
            {showsChannelTitle ? `${video.channelTitle} · ${timeAgo}` : timeAgo}
          </Text>
        </>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    gap: tvSpacing.small / 2,
  },
  thumbnail: {
    aspectRatio: 16 / 9,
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
  newBadge: {
    position: 'absolute',
    left: tvSpacing.small / 2,
    top: tvSpacing.small / 2,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
    color: colors.onAccent,
    backgroundColor: colors.accent,
    fontSize: tvFontSizes.caption,
    fontWeight: '800',
    letterSpacing: 0.5,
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
