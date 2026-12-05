import { Platform, StyleSheet, Switch } from 'react-native';

import { colors } from '@/theme/colors';

type AccentSwitchProps = {
  isOn: boolean;
  onToggle: (isOn: boolean) => void;
};

/**
 * The platform's own switch (Material on Android, the iOS switch on iPhone) in the accent color.
 * It is hidden from screen readers: the row holding it is the accessible control, so the
 * switch isn't announced twice.
 */
export function AccentSwitch({ isOn, onToggle }: AccentSwitchProps) {
  return (
    <Switch
      value={isOn}
      onValueChange={onToggle}
      trackColor={{ false: colors.surfaceBorder, true: TRACK_ON_COLOR }}
      thumbColor={ANDROID_THUMB_COLORS?.[isOn ? 'on' : 'off']}
      ios_backgroundColor={colors.surfaceBorder}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.switch}
    />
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
  switch: Platform.select({
    ios: { transform: [{ scale: IOS_SWITCH_SCALE }] },
    default: {},
  }),
});
