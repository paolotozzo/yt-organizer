import { Pressable, StyleSheet, Text } from 'react-native';

import { AccentSwitch } from '@/components/AccentSwitch';
import { colors, spacing } from '@/theme/colors';

type LabeledSwitchProps = {
  label: string;
  isOn: boolean;
  onToggle: (isOn: boolean) => void;
  /** Read out instead of the label when the short label needs more context. */
  accessibilityLabel?: string;
};

/**
 * A yes/no list option, such as hiding watched videos: a short label with the platform's own
 * switch (Material on Android, the iOS switch on iPhone). Tapping the label flips it too.
 */
export function LabeledSwitch({
  label,
  isOn,
  onToggle,
  accessibilityLabel,
}: LabeledSwitchProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => onToggle(!isOn)}
      hitSlop={8}
      style={styles.row}
    >
      <Text style={[styles.label, isOn && styles.activeLabel]}>{label}</Text>
      <AccentSwitch isOn={isOn} onToggle={onToggle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  activeLabel: {
    color: colors.textPrimary,
  },
});
