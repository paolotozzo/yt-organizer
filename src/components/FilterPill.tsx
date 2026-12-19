import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';

type FilterPillProps = {
  label: string;
  /** A small icon before the label, e.g. a pin. */
  iconName?: IconName;
  /** Drawn before the label instead of an icon, e.g. a channel avatar. */
  leading?: ReactNode;
  isSelected: boolean;
  /** Greyed out but still tappable, e.g. a locked topic that says why when tapped. */
  isDimmed?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityHint?: string;
};

export const FILTER_PILL_HEIGHT = 36;

/** One choice in a horizontal row of filters; the selected one is filled with the accent. */
export function FilterPill({
  label,
  iconName,
  leading,
  isSelected,
  isDimmed = false,
  onPress,
  onLongPress,
  accessibilityHint,
}: FilterPillProps) {
  const contentColor = isSelected ? colors.onAccent : colors.textPrimary;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      style={({ pressed }) => [
        styles.pill,
        leading ? styles.pillWithLeading : null,
        isSelected && styles.selectedPill,
        pressed && !isSelected && styles.pressedPill,
        isDimmed && styles.dimmedPill,
      ]}
    >
      {leading}
      {iconName && !leading ? (
        <MaterialCommunityIcons name={iconName} size={14} color={contentColor} />
      ) : null}
      <Text
        style={[styles.label, { color: contentColor }, isSelected && styles.selectedLabel]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
    height: FILTER_PILL_HEIGHT,
    maxWidth: 220,
    paddingHorizontal: 14,
    borderRadius: FILTER_PILL_HEIGHT / 2,
    borderWidth: 1,
    borderColor: colors.surface,
    backgroundColor: colors.surface,
  },
  pillWithLeading: {
    gap: spacing.small,
    paddingLeft: spacing.extraSmall,
  },
  selectedPill: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  pressedPill: {
    backgroundColor: colors.surfaceBorder,
  },
  dimmedPill: {
    opacity: 0.5,
  },
  label: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  selectedLabel: {
    fontWeight: '700',
  },
});
