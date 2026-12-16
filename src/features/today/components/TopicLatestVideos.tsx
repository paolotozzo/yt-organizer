import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import type { TopicVideo } from '@/features/topics/topicFeed';
import { colors, spacing } from '@/theme/colors';

import { buildDescriptionSnippet } from '../descriptionSnippet';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

type TopicLatestVideosProps = {
  topicName: string;
  /** The newest videos to show, newest first. */
  videos: readonly TopicVideo[];
  getChannelTitle: (channelId: string) => string;
  now: number;
  onPressVideo: (video: TopicVideo) => void;
  onSeeAll: () => void;
};

const THUMBNAIL_WIDTH = 128;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

/** A topic's name with its newest videos below, each with the start of its description. */
export function TopicLatestVideos({
  topicName,
  videos,
  getChannelTitle,
  now,
  onPressVideo,
  onSeeAll,
}: TopicLatestVideosProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.topicName} numberOfLines={1} accessibilityRole="header">
          {topicName}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('today.seeAllOf', { topic: topicName })}
          onPress={onSeeAll}
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.seeAll}>{t('today.seeAll')}</Text>
        </Pressable>
      </View>

      {videos.map((video) => (
        <LatestVideoRow
          key={video.videoId}
          video={video}
          channelTitle={getChannelTitle(video.channelId)}
          now={now}
          onPress={onPressVideo}
        />
      ))}
    </View>
  );
}

type LatestVideoRowProps = {
  video: TopicVideo;
  channelTitle: string;
  now: number;
  onPress: (video: TopicVideo) => void;
};

const LatestVideoRow = memo(function LatestVideoRow({
  video,
  channelTitle,
  now,
  onPress,
}: LatestVideoRowProps) {
  const snippet = buildDescriptionSnippet(video.description);
  const details = [channelTitle, formatTimeAgo(video.publishedAt, now)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${video.title}. ${details}`}
      accessibilityHint={i18n.t('videos.playHint')}
      onPress={() => onPress(video)}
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
        {snippet ? (
          <Text style={styles.snippet} numberOfLines={2}>
            {snippet}
          </Text>
        ) : null}
        <Text style={styles.details} numberOfLines={1}>
          {details}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.large,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.medium,
    paddingHorizontal: spacing.medium,
    marginBottom: spacing.extraSmall,
  },
  topicName: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  seeAll: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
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
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  snippet: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  details: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});
