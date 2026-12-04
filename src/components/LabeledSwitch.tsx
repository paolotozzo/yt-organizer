import { Platform, Pressable, StyleSheet, Switch, Text } from 'react-native';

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
      <Switch
        value={isOn}
        onValueChange={onToggle}
        trackColor={{ false: colors.surfaceBorder, true: TRACK_ON_COLOR }}
        thumbColor={ANDROID_THUMB_COLORS?.[isOn ? 'on' : 'off']}
        ios_backgroundColor={colors.surfaceBorder}
        // The row is the accessible control, so the switch isn't announced twice.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.switch}
      />
    </Pressable>
  );
}

/**
 * On Android, Material switches show the thumb in the accent over a lighter track; the iOS
 * switch fills its whole track with the color, so it gets the full accent there.
 */
const TRACK_ON_COLOR = Platform.OS === 'android' ? colors.selectionBackground : colors.accent;

/** Android's thumb takes the accent when on; iOS keeps its own white thumb. */
const ANDROID_THUMB_COLORS =
  Platform.OS === 'android' ? { on: colors.accent, off: colors.textSecondary } : null;

/** The iOS switch is larger than Android's; scaled down it fits a toolbar row. */
const IOS_SWITCH_SCALE = 0.8;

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
  switch: Platform.select({
    ios: { transform: [{ scale: IOS_SWITCH_SCALE }] },
    default: {},
  }),
});
