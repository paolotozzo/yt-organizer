import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { memo, useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CARD_GRID_CARD_PADDING } from '@/components/CardGrid';
import { IconButton, type IconName } from '@/components/IconButton';
import { useVideoHoverPreview } from '@/features/player/components/VideoHoverPreview';
import { WatchProgressBar } from '@/features/player/components/WatchProgressBar';
import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';

/** Video tiles are about this wide in a CardGrid: smaller than a video list's cards. */
export const VIDEO_TILE_TARGET_WIDTH = 264;

type VideoTileProps = {
  videoId: string;
  thumbnailUrl: string | null;
  title: string;
  /** One quiet line under the title, e.g. "Channel · 12 min". */
  details: string;
  /** A short line above the title in the accent color, e.g. "01 · MONEY". */
  eyebrow?: string;
  /** Shows a check mark before the eyebrow and dims the tile, for a video already watched. */
  isWatched?: boolean;
  accessibilityHint: string;
  onPress: () => void;
  /** A small button beside the texts, e.g. to take the video out of a selection. */
  action?: {
    iconName: IconName;
    accessibilityLabel: string;
    onPress: () => void;
  };
};

/**
 * A video as a card in the web app's desktop layout: its thumbnail with how much was watched,
 * and its title and details below. Made for a CardGrid, several to a row. Resting the mouse on
 * it plays a preview (see VideoHoverPreview).
 */
export const VideoTile = memo(function VideoTile({
  videoId,
  thumbnailUrl,
  title,
  details,
  eyebrow,
  isWatched = false,
  accessibilityHint,
  onPress,
  action,
}: VideoTileProps) {
  const thumbnailRef = useRef<ComponentRef<typeof View>>(null);
  const preview = useVideoHoverPreview(
    { videoId, title, details, onOpen: onPress },
    thumbnailRef,
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, details].filter(Boolean).join('. ')}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onHoverIn={preview.onHoverIn}
      onHoverOut={preview.onHoverOut}
      style={(state) => [
        styles.tile,
        isWatched && styles.watchedTile,
        isHovered(state) && styles.hoveredTile,
        state.pressed && styles.pressedTile,
      ]}
    >
      <View ref={thumbnailRef} style={styles.thumbnailContainer}>
        {thumbnailUrl ? (
          <Image
            source={{ uri: thumbnailUrl }}
            style={styles.thumbnail}
            // "high" thumbnails are 4:3 with black bars; covering a 16:9 frame crops them off.
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={videoId}
            transition={150}
          />
        ) : null}
        <WatchProgressBar videoId={videoId} />
      </View>

      <View style={styles.caption}>
        <View style={styles.texts}>
          {eyebrow ? (
            <View style={styles.eyebrowLine}>
              {isWatched ? (
                <MaterialCommunityIcons name="check-circle" size={14} color={colors.accent} />
              ) : null}
              <Text style={styles.eyebrow} numberOfLines={1}>
                {eyebrow}
              </Text>
            </View>
          ) : null}
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.details} numberOfLines={1}>
            {details}
          </Text>
        </View>
        {action ? (
          <IconButton
            iconName={action.iconName}
            size={18}
            accessibilityLabel={action.accessibilityLabel}
            onPress={action.onPress}
            style={styles.actionButton}
          />
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  tile: {
    gap: spacing.small,
    padding: CARD_GRID_CARD_PADDING,
    borderRadius: 16,
  },
  watchedTile: {
    opacity: 0.55,
  },
  hoveredTile: {
    backgroundColor: colors.surfaceHovered,
  },
  pressedTile: {
    opacity: 0.7,
  },
  thumbnailContainer: {
    aspectRatio: 16 / 9,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.extraSmall,
    paddingLeft: 2,
  },
  texts: {
    flex: 1,
    gap: 3,
  },
  eyebrowLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
  },
  eyebrow: {
    flexShrink: 1,
    color: colors.accent,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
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
  // Smaller than a phone's touch target: a mouse pointer needs less, and the tile stays compact.
  actionButton: {
    minWidth: 32,
    minHeight: 32,
    marginTop: -4,
    marginRight: -4,
  },
});
