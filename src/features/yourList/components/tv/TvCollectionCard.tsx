import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StackedThumbnail } from '@/components/StackedThumbnail';
import type { VideoCollection } from '@/features/yourList/useVideoCollections';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvCollectionCardProps = {
  collection: VideoCollection;
  onPress: (collection: VideoCollection) => void;
  width: number;
};

/**
 * A list of videos in a TV grid: its cover stacked like a pile of videos, outlined and zoomed
 * when focused, then its name and how many videos it has.
 */
export const TvCollectionCard = memo(function TvCollectionCard({
  collection,
  onPress,
  width,
}: TvCollectionCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${collection.name}, ${collection.details}`}
      onPress={() => onPress(collection)}
      style={[styles.card, { width }]}
    >
      {({ focused }) => (
        <>
          <View style={focused && styles.focusedThumbnail}>
            <StackedThumbnail
              imageUrl={collection.coverUrl}
              badgeIconName={collection.iconName}
              width={width}
              tintsBackCard={false}
              frontCardStyle={[styles.frontCard, focused && styles.focusedFrontCard]}
            />
          </View>
          <Text style={[styles.name, focused && styles.focusedName]} numberOfLines={2}>
            {collection.name}
          </Text>
          <Text style={styles.details} numberOfLines={1}>
            {collection.details}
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
  focusedThumbnail: {
    transform: [{ scale: tvFocus.scale }],
  },
  frontCard: {
    borderWidth: tvFocus.borderWidth,
    borderColor: 'transparent',
  },
  focusedFrontCard: {
    borderColor: tvFocus.borderColor,
  },
  name: {
    marginTop: tvSpacing.small / 2,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    fontWeight: '600',
    lineHeight: 19,
  },
  focusedName: {
    color: colors.textPrimary,
  },
  details: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.caption,
  },
});
