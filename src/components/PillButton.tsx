import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';

type PillButtonProps = {
  iconName: IconName;
  label: string;
  onPress: () => void;
  accessibilityHint?: string;
};

/** A rounded button with an icon and a short label, for rows of actions. */
export function PillButton({ iconName, label, onPress, accessibilityHint }: PillButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={(state) => [
        styles.pill,
        isHovered(state) && styles.hovered,
        state.pressed && styles.pressed,
      ]}
    >
      <MaterialCommunityIcons name={iconName} size={18} color={colors.accent} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    minHeight: 40,
    paddingHorizontal: spacing.medium,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  // Under a mouse pointer, in the web app.
  hovered: {
    borderColor: colors.controlBorderHovered,
    backgroundColor: colors.surfaceHovered,
  },
  pressed: {
    backgroundColor: colors.surfaceBorder,
  },
  label: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
});
