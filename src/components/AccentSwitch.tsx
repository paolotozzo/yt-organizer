import { Platform, StyleSheet, Switch } from 'react-native';

import { colors } from '@/theme/colors';

type AccentSwitchProps = {
  isOn: boolean;
  onToggle: (isOn: boolean) => void;
};

/**
 * The platform's own switch (Material on Android and the web, the iOS switch on iPhone) in the
 * accent color.
 * It is hidden from screen readers: the row holding it is the accessible control, so the
 * switch isn't announced twice.
 */
export function AccentSwitch({ isOn, onToggle }: AccentSwitchProps) {
  return (
    <Switch
      value={isOn}
      onValueChange={onToggle}
      trackColor={{ false: colors.surfaceBorder, true: TRACK_ON_COLOR }}
      thumbColor={MATERIAL_THUMB_COLORS?.[isOn ? 'on' : 'off']}
      {...WEB_THUMB_PROPS}
      ios_backgroundColor={colors.surfaceBorder}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.switch}
    />
  );
}

/** The web's switch is drawn in the Material style, so it takes Android's colors. */
const IS_MATERIAL_SWITCH = Platform.OS !== 'ios';

/**
 * Material switches show the thumb in the accent over a lighter track; the iOS switch fills its
 * whole track with the color, so it gets the full accent there.
 */
const TRACK_ON_COLOR = IS_MATERIAL_SWITCH ? colors.selectionBackground : colors.accent;

/** The Material thumb takes the accent when on; iOS keeps its own white thumb. */
const MATERIAL_THUMB_COLORS = IS_MATERIAL_SWITCH
  ? { on: colors.accent, off: colors.textSecondary }
  : null;

/**
 * react-native-web uses `thumbColor` only while the switch is off. When on, it reads this prop of
 * its own (missing from React Native's types) and is teal without it.
 */
const WEB_THUMB_PROPS = Platform.OS === 'web' ? { activeThumbColor: colors.accent } : null;

/** The iOS switch is larger than Android's; scaled down it fits a toolbar row. */
const IOS_SWITCH_SCALE = 0.8;

const styles = StyleSheet.create({
  switch: Platform.select({
    ios: { transform: [{ scale: IOS_SWITCH_SCALE }] },
    default: {},
  }),
});
