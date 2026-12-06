import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChannelPlaylist } from '@/features/playlists/channelPlaylist';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { TV_VIDEO_CARD_WIDTH } from '@/features/videos/components/tv/TvVideoCard';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvPlaylistCardProps = {
  playlist: ChannelPlaylist;
  onPress: (playlist: ChannelPlaylist) => void;
  /** The card's width in a grid, which sizes its columns to the screen; rows use the default. */
  width?: number;
};

/**
 * A playlist in a TV grid, the size of a video card: its cover (YouTube's 320 x 180 one, light
 * on a Chromecast's memory) with the video count, then its title.
 */
export const TvPlaylistCard = memo(function TvPlaylistCard({
  playlist,
  onPress,
  width = TV_VIDEO_CARD_WIDTH,
}: TvPlaylistCardProps) {
  const videoCount = formatVideoCount(playlist.itemCount);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${playlist.title}, ${videoCount}`}
      onPress={() => onPress(playlist)}
      style={[styles.card, { width }]}
    >
      {({ focused }) => (
        <>
          <View style={[styles.thumbnail, focused && styles.focusedThumbnail]}>
            {playlist.thumbnailUrl ? (
              <Image
                source={playlist.thumbnailUrl}
                recyclingKey={playlist.playlistId}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : null}
            <View style={styles.countBadge}>
              <MaterialCommunityIcons name="playlist-play" size={16} color={colors.onMedia} />
              <Text style={styles.countBadgeText}>{playlist.itemCount}</Text>
            </View>
          </View>
          <Text style={[styles.title, focused && styles.focusedTitle]} numberOfLines={2}>
            {playlist.title}
          </Text>
          <Text style={styles.details} numberOfLines={1}>
            {videoCount}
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
  countBadge: {
    position: 'absolute',
    right: tvSpacing.small / 2,
    bottom: tvSpacing.small / 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: colors.mediaOverlay,
  },
  countBadgeText: {
    color: colors.onMedia,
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
