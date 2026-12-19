import { Image } from 'expo-image';
import { memo, useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import { describeUnfinishedVideo } from '@/features/player/describeUnfinishedVideo';
import { usePlayVideo } from '@/features/player/WatchQueueProvider';
import type { UnfinishedVideo } from '@/features/player/watchProgress';
import { colors, spacing } from '@/theme/colors';
import { i18n } from '@/i18n/i18n';

const CARD_WIDTH = 168;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

type ContinueWatchingRowProps = {
  unfinishedVideos: readonly UnfinishedVideo[];
};

/** Videos to pick up where they were left, as cards that scroll sideways. */
export function ContinueWatchingRow({ unfinishedVideos }: ContinueWatchingRowProps) {
  const playVideo = usePlayVideo();
  const continueVideo = useCallback(
    (videoId: string) =>
      playVideo(
        videoId,
        unfinishedVideos.map(({ video }) => video),
      ),
    [playVideo, unfinishedVideos],
  );

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {i18n.t('yourList.continueWatching')}
      </Text>
      <FlatList
        horizontal
        data={unfinishedVideos}
        keyExtractor={({ video }) => video.videoId}
        renderItem={({ item }) => (
          <ContinueWatchingCard unfinishedVideo={item} onPress={continueVideo} />
        )}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.cards}
      />
    </View>
  );
}

type ContinueWatchingCardProps = {
  unfinishedVideo: UnfinishedVideo;
  onPress: (videoId: string) => void;
};

const ContinueWatchingCard = memo(function ContinueWatchingCard({
  unfinishedVideo,
  onPress,
}: ContinueWatchingCardProps) {
  const { video } = unfinishedVideo;
  const details = describeUnfinishedVideo(unfinishedVideo);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${video.title}. ${details}`}
      accessibilityHint={i18n.t('home.continueHint')}
      onPress={() => onPress(video.videoId)}
      style={({ pressed }) => [styles.card, pressed && styles.pressedCard]}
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
      <Text style={styles.title} numberOfLines={2}>
        {video.title}
      </Text>
      <Text style={styles.details} numberOfLines={1}>
        {details}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  section: {
    gap: spacing.small,
    paddingTop: spacing.large,
    paddingBottom: spacing.large,
  },
  sectionTitle: {
    paddingHorizontal: spacing.medium,
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  cards: {
    gap: spacing.medium,
    paddingHorizontal: spacing.medium,
  },
  card: {
    width: CARD_WIDTH,
    gap: spacing.extraSmall,
  },
  pressedCard: {
    opacity: 0.6,
  },
  thumbnailContainer: {
    aspectRatio: THUMBNAIL_ASPECT_RATIO,
    marginBottom: spacing.extraSmall,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  details: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});
