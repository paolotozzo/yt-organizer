import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';

import { StackedThumbnail } from './StackedThumbnail';

type CollectionRowProps = {
  name: string;
  /** One quiet line under the name, e.g. "12 videos". */
  details: string;
  /** Shows the details in the accent color, e.g. when something in the collection is new. */
  areDetailsHighlighted?: boolean;
  /** The thumbnail standing for the collection; null shows its icon instead. */
  imageUrl: string | null;
  /** What kind of collection it is. */
  iconName: IconName;
  /** A small icon before the name, e.g. a pin. */
  nameIconName?: IconName;
  accessibilityHint: string;
  onPress: () => void;
  onLongPress?: () => void;
  /** A control at the end of the row, e.g. a menu button. */
  children?: ReactNode;
};

const THUMBNAIL_WIDTH = 168;

/**
 * A collection of videos, such as a topic or a list: a thumbnail stacked like a pile of videos,
 * its name and a line of details. Tapping it opens the collection.
 */
export function CollectionRow({
  name,
  details,
  areDetailsHighlighted = false,
  imageUrl,
  iconName,
  nameIconName,
  accessibilityHint,
  onPress,
  onLongPress,
  children,
}: CollectionRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${details}`}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <StackedThumbnail imageUrl={imageUrl} badgeIconName={iconName} width={THUMBNAIL_WIDTH} />
      <View style={styles.texts}>
        <View style={styles.nameRow}>
          {nameIconName ? (
            <MaterialCommunityIcons name={nameIconName} size={16} color={colors.textSecondary} />
          ) : null}
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
        </View>
        <Text
          style={[styles.details, areDetailsHighlighted && styles.highlightedDetails]}
          numberOfLines={2}
        >
          {details}
        </Text>
      </View>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingLeft: spacing.medium,
    paddingRight: spacing.extraSmall,
    paddingVertical: spacing.small,
  },
  // Fading instead of tinting the row keeps the gap between the stacked cards invisible.
  pressedRow: {
    opacity: 0.7,
  },
  texts: {
    flex: 1,
    gap: spacing.extraSmall,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
  },
  name: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  details: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  highlightedDetails: {
    color: colors.accent,
  },
});
