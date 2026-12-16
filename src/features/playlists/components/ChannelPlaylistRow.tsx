import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChannelPlaylist } from '@/features/playlists/channelPlaylist';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

const THUMBNAIL_WIDTH = 160;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

type ChannelPlaylistRowProps = {
  playlist: ChannelPlaylist;
  onPress: (playlist: ChannelPlaylist) => void;
};

/** A playlist on a channel's Playlists tab: its cover with the video count, then its title. */
export const ChannelPlaylistRow = memo(function ChannelPlaylistRow({
  playlist,
  onPress,
}: ChannelPlaylistRowProps) {
  const { t } = useTranslation();
  const videoCount = formatVideoCount(playlist.itemCount);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${playlist.title}, ${videoCount}`}
      accessibilityHint={t('playlists.openHint')}
      onPress={() => onPress(playlist)}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <View style={styles.thumbnailContainer}>
        {playlist.thumbnailUrl ? (
          <Image
            source={{ uri: playlist.thumbnailUrl }}
            style={styles.thumbnail}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={playlist.playlistId}
            transition={150}
          />
        ) : null}
        <View style={styles.countBadge}>
          <MaterialCommunityIcons name="playlist-play" size={14} color={colors.onMedia} />
          <Text style={styles.countBadgeText}>{playlist.itemCount}</Text>
        </View>
      </View>
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={2}>
          {playlist.title}
        </Text>
        <Text style={styles.videoCount}>{videoCount}</Text>
      </View>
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
    opacity: 0.8,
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
  countBadge: {
    position: 'absolute',
    right: spacing.extraSmall,
    bottom: spacing.extraSmall,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.mediaOverlay,
  },
  countBadgeText: {
    color: colors.onMedia,
    fontSize: 12,
    fontWeight: '700',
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
  videoCount: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});
