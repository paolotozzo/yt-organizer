import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { memo, useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { IconButton, type IconName } from '@/components/IconButton';
import { useVideoHoverPreview } from '@/features/player/components/VideoHoverPreview';
import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { formatCompactCount, formatDuration } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';
import { i18n } from '@/i18n/i18n';

type VideoCardProps = {
  video: ChannelVideo;
  channel: Pick<SubscribedChannel, 'title' | 'thumbnailUrl'>;
  now: number;
  onPress: (video: ChannelVideo) => void;
  /** The button beside the title, e.g. to save the video or to remove it from a list. */
  action: VideoCardAction;
  /** A card in a grid (the web app's desktop layout): rounded thumbnail, no side margin. */
  isGridCell?: boolean;
};

export type VideoCardAction = {
  iconName: IconName;
  /** Read out with the video title, e.g. "Save" becomes "Save <title>". */
  label: string;
  onPress: (video: ChannelVideo) => void;
};

const CHANNEL_AVATAR_SIZE = 36;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

/**
 * Full-width thumbnail with its length and how much was watched, then the title, channel,
 * views and age below, and an action button beside them.
 */
export const VideoCard = memo(function VideoCard({
  video,
  channel,
  now,
  onPress,
  action,
  isGridCell = false,
}: VideoCardProps) {
  // Only the desktop grid previews videos; an upcoming premiere has nothing to play yet.
  const canPreview =
    isGridCell && video.isEmbeddable !== false && video.liveStatus !== 'upcoming';
  const thumbnailRef = useRef<ComponentRef<typeof View>>(null);
  const preview = useVideoHoverPreview(
    canPreview
      ? {
          videoId: video.videoId,
          title: video.title,
          details: channel.title,
          onOpen: () => onPress(video),
        }
      : null,
    thumbnailRef,
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={video.title}
      accessibilityHint={i18n.t('videos.playHint')}
      onPress={() => onPress(video)}
      onHoverIn={preview.onHoverIn}
      onHoverOut={preview.onHoverOut}
      style={({ pressed }) => [styles.card, pressed && styles.pressedCard]}
    >
      <View
        ref={thumbnailRef}
        style={[styles.thumbnailContainer, isGridCell && styles.gridThumbnailContainer]}
      >
        {video.thumbnailUrl ? (
          <Image
            source={{ uri: video.thumbnailUrl }}
            style={styles.thumbnail}
            // "high" thumbnails are 4:3 with black bars; covering a 16:9 frame crops them off.
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={video.videoId}
            transition={150}
          />
        ) : null}
        <ThumbnailBadge video={video} />
        <WatchProgressBar videoId={video.videoId} />
      </View>

      <View style={[styles.details, isGridCell && styles.gridDetails]}>
        <Avatar imageUrl={channel.thumbnailUrl} name={channel.title} size={CHANNEL_AVATAR_SIZE} />
        <View style={styles.texts}>
          <Text style={styles.title} numberOfLines={2}>
            {video.title}
          </Text>
          <VideoMetadata video={video} channelTitle={channel.title} now={now} />
        </View>
        <IconButton
          iconName={action.iconName}
          color={colors.textSecondary}
          accessibilityLabel={`${action.label} ${video.title}`}
          onPress={() => action.onPress(video)}
          style={styles.saveButton}
        />
      </View>
    </Pressable>
  );
});

function ThumbnailBadge({ video }: { video: ChannelVideo }) {
  if (video.liveStatus === 'live') {
    return (
      <View style={[styles.badge, styles.liveBadge]}>
        <Text style={[styles.badgeText, styles.liveBadgeText]}>{i18n.t('videos.liveBadge')}</Text>
      </View>
    );
  }

  if (video.liveStatus === 'upcoming') {
    return (
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{i18n.t('videos.upcomingBadge')}</Text>
      </View>
    );
  }

  if (video.durationSeconds === null) {
    return null;
  }

  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{formatDuration(video.durationSeconds)}</Text>
    </View>
  );
}

type VideoMetadataProps = {
  video: ChannelVideo;
  channelTitle: string;
  now: number;
};

function VideoMetadata({ video, channelTitle, now }: VideoMetadataProps) {
  return (
    <View style={styles.metadata}>
      <Text style={styles.metadataText} numberOfLines={1}>
        {channelTitle}
      </Text>
      {video.viewCount !== null ? (
        <View style={styles.viewCount} accessibilityLabel={i18n.t('videos.viewCount', { count: video.viewCount })} accessible>
          <MaterialCommunityIcons name="play-outline" size={14} color={colors.textSecondary} />
          <Text style={styles.metadataText}>{formatCompactCount(video.viewCount)}</Text>
        </View>
      ) : null}
      <Text style={styles.metadataText}>{formatTimeAgo(video.publishedAt, now)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.large,
  },
  pressedCard: {
    opacity: 0.8,
  },
  thumbnailContainer: {
    width: '100%',
    aspectRatio: THUMBNAIL_ASPECT_RATIO,
    backgroundColor: colors.surface,
  },
  gridThumbnailContainer: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    right: spacing.small,
    bottom: spacing.small,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.mediaOverlay,
  },
  liveBadge: {
    backgroundColor: colors.accent,
  },
  liveBadgeText: {
    color: colors.onAccent,
  },
  badgeText: {
    color: colors.onMedia,
    fontSize: 12,
    fontWeight: '700',
  },
  details: {
    flexDirection: 'row',
    gap: spacing.medium,
    paddingTop: spacing.medium,
    paddingLeft: spacing.medium,
  },
  gridDetails: {
    paddingTop: spacing.small + 4,
    paddingLeft: 0,
  },
  saveButton: {
    // Lines the icon up with the first line of the title.
    marginTop: -spacing.small,
  },
  texts: {
    flex: 1,
    gap: spacing.extraSmall,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 21,
  },
  metadata: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  metadataText: {
    flexShrink: 1,
    color: colors.textSecondary,
    fontSize: 13,
  },
  viewCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});
