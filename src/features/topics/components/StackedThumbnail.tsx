import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';

type StackedThumbnailProps = {
  imageUrl: string | null;
  /** Shown in a small badge in the corner, saying what kind of collection this is. */
  badgeIconName: IconName;
  width: number;
};

const ASPECT_RATIO = 16 / 9;
/** How far the card behind peeks out above the thumbnail. */
const STACK_OFFSET = 6;
const BACK_CARD_INSET = 12;
const CORNER_RADIUS = 12;

/**
 * A rounded thumbnail with a second card peeking out behind it, so it reads as a pile of
 * videos. The back card is the same image blurred and darkened, so its color matches.
 */
export function StackedThumbnail({ imageUrl, badgeIconName, width }: StackedThumbnailProps) {
  const height = width / ASPECT_RATIO;

  return (
    <View style={{ width, height: height + STACK_OFFSET }}>
      <View style={[styles.backCard, { height }]}>
        {imageUrl ? (
          <>
            <Image
              source={{ uri: imageUrl }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
              blurRadius={12}
            />
            <View style={styles.backCardShade} />
          </>
        ) : null}
      </View>
      <View style={[styles.frontCard, { height }]}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={StyleSheet.absoluteFill}
            // Feed thumbnails are 4:3 with black bars; covering a 16:9 frame crops them off.
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={imageUrl}
            transition={150}
          />
        ) : (
          <MaterialCommunityIcons
            name={badgeIconName}
            size={32}
            color={colors.textSecondary}
            style={styles.placeholderIcon}
          />
        )}
        {imageUrl ? (
          <View style={styles.badge}>
            <MaterialCommunityIcons name={badgeIconName} size={16} color={colors.onMedia} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backCard: {
    position: 'absolute',
    top: 0,
    left: BACK_CARD_INSET,
    right: BACK_CARD_INSET,
    overflow: 'hidden',
    borderRadius: CORNER_RADIUS,
    backgroundColor: colors.surfaceBorder,
  },
  backCardShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  frontCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: CORNER_RADIUS,
    backgroundColor: colors.surface,
  },
  placeholderIcon: {
    opacity: 0.6,
  },
  badge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    padding: 4,
    borderRadius: 8,
    backgroundColor: colors.mediaOverlay,
  },
});
