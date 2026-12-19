import { Platform, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme/colors';

/**
 * The tab bar's own height above the safe area. The apps use React Navigation's default for
 * icon + label, where a label slightly too tall just runs into the space below. Browsers shrink
 * the label to the bar instead, cutting its text off, so the web needs room for all of it.
 */
const TAB_BAR_CONTENT_HEIGHT = Platform.OS === 'web' ? 57 : 49;

/**
 * Android's navigation buttons (or gesture handle) fill the whole bottom inset, or sit right
 * below the window when it has none, so labels resting on that edge look glued to them. iOS
 * keeps its inset as empty room around the thin home indicator, which already separates them.
 */
const SPACING_ABOVE_SYSTEM_NAVIGATION = Platform.OS === 'android' ? spacing.small : 0;

/**
 * Sizes the phone tab bar for the device's bottom safe area: it grows by the system navigation
 * inset (3-button bar, gesture handle or home indicator) plus a gap, so the tabs sit above the
 * system controls on every device instead of against them.
 */
export function usePhoneTabBarSafeAreaStyle(): ViewStyle {
  const { bottom } = useSafeAreaInsets();
  const spacingBelowTabs = bottom + SPACING_ABOVE_SYSTEM_NAVIGATION;

  return {
    height: TAB_BAR_CONTENT_HEIGHT + spacingBelowTabs,
    paddingBottom: spacingBelowTabs,
  };
}
