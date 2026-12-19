import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CARD_GRID_CARD_PADDING } from '@/components/CardGrid';
import type { IconName } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';

import { StackedThumbnail } from './StackedThumbnail';

const CARD_PADDING = CARD_GRID_CARD_PADDING;

type CollectionCardProps = {
  /** The card's whole width, as CardGrid gives it. */
  width: number;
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
  /** A control beside the name, e.g. a menu button. */
  children?: ReactNode;
};

/** A collection of videos as a card: its stacked thumbnail, with its name and details below. */
export function CollectionCard({
  width,
  name,
  details,
  areDetailsHighlighted = false,
  imageUrl,
  iconName,
  nameIconName,
  accessibilityHint,
  onPress,
  children,
}: CollectionCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${details}`}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={(state) => [
        styles.card,
        isHovered(state) && styles.hoveredCard,
        state.pressed && styles.pressedCard,
      ]}
    >
      <StackedThumbnail
        imageUrl={imageUrl}
        badgeIconName={iconName}
        width={width - 2 * CARD_PADDING}
      />
      <View style={styles.caption}>
        <View style={styles.texts}>
          <View style={styles.nameRow}>
            {nameIconName ? (
              <MaterialCommunityIcons name={nameIconName} size={15} color={colors.textSecondary} />
            ) : null}
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
          </View>
          <Text
            style={[styles.details, areDetailsHighlighted && styles.highlightedDetails]}
            numberOfLines={1}
          >
            {details}
          </Text>
        </View>
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.small,
    padding: CARD_PADDING,
    borderRadius: 18,
  },
  hoveredCard: {
    backgroundColor: colors.surfaceHovered,
  },
  pressedCard: {
    opacity: 0.7,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
    minHeight: 44,
    paddingLeft: spacing.extraSmall,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
  },
  name: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  details: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  highlightedDetails: {
    color: colors.accent,
  },
});
