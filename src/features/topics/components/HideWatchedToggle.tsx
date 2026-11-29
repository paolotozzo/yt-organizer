import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, spacing } from '@/theme/colors';

type HideWatchedToggleProps = {
  isOn: boolean;
  onToggle: (isOn: boolean) => void;
};

/** A checkbox-style chip that hides the videos the user already watched in the app. */
export function HideWatchedToggle({ isOn, onToggle }: HideWatchedToggleProps) {
  const contentColor = isOn ? colors.accent : colors.textSecondary;

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel="Hide watched videos"
      onPress={() => onToggle(!isOn)}
      hitSlop={8}
      style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
    >
      <MaterialCommunityIcons
        name={isOn ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={20}
        color={contentColor}
      />
      <Text style={[styles.label, { color: isOn ? colors.textPrimary : colors.textSecondary }]}>
        Hide watched
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
    paddingVertical: spacing.extraSmall,
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
