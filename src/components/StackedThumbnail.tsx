import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';

type StackedThumbnailProps = {
  imageUrl: string | null;
  /** Shown in a small badge in the corner, saying what kind of collection this is. */
  badgeIconName: IconName;
  width: number;
  /**
   * False leaves the card behind in one plain color. Blurring an image for each card is too much
   * for a Chromecast.
   */
  tintsBackCard?: boolean;
  /** Border only, e.g. to mark the focused card on the TV. */
  frontCardStyle?: StyleProp<ViewStyle>;
};

const ASPECT_RATIO = 16 / 9;
/** How much of the card behind shows above the thumbnail, as a share of its height. */
const PEEK_FRACTION = 0.1;
/** How much narrower the card behind is on each side, as a share of the width. */
const BACK_CARD_INSET_FRACTION = 0.07;
/** A thin line of background between the two cards, so they read as separate layers. */
const LAYER_GAP = 2;
const CORNER_RADIUS = 12;
/** Blurring this much averages the thumbnail into one muted tint of its colors. */
const TINT_BLUR_RADIUS = 40;

/**
 * A rounded thumbnail with a narrower card peeking out above it, like the top video of a
 * deck, standing for a collection of videos. The card behind is the same image blurred into a
 * muted tint of its colors.
 */
export function StackedThumbnail({
  imageUrl,
  badgeIconName,
  width,
  tintsBackCard = true,
  frontCardStyle,
}: StackedThumbnailProps) {
  const height = width / ASPECT_RATIO;
  const peekHeight = Math.round(height * PEEK_FRACTION);
  const backCardInset = Math.round(width * BACK_CARD_INSET_FRACTION);

  return (
    <View style={{ width, height: height + peekHeight }}>
      <View
        style={[
          styles.backCard,
          { left: backCardInset, right: backCardInset, height: peekHeight + CORNER_RADIUS },
        ]}
      >
        {imageUrl && tintsBackCard ? (
          <>
            <Image
              source={{ uri: imageUrl }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
              blurRadius={TINT_BLUR_RADIUS}
            />
            <View style={styles.backCardShade} />
          </>
        ) : null}
      </View>
      {/* Cuts the gap line out of the card behind, just above the front card. */}
      <View style={[styles.layerGap, { top: peekHeight - LAYER_GAP, height: height + LAYER_GAP }]} />
      <View style={[styles.frontCard, { height }, frontCardStyle]}>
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
    overflow: 'hidden',
    borderTopLeftRadius: CORNER_RADIUS,
    borderTopRightRadius: CORNER_RADIUS,
    backgroundColor: colors.surfaceBorder,
  },
  backCardShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
  },
  layerGap: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: CORNER_RADIUS + LAYER_GAP,
    backgroundColor: colors.background,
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
