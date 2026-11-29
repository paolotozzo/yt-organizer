import { RefreshControl, type RefreshControlProps } from 'react-native';

import { colors } from '@/theme/colors';

/**
 * Pull to refresh in the app's accent color, for lists. Every prop is passed through: on
 * Android the scroll view clones this element and hands it the list itself as children and
 * its style, so dropping them would leave the list blank.
 */
export function AccentRefreshControl(props: RefreshControlProps) {
  return (
    <RefreshControl
      tintColor={colors.accent}
      colors={[colors.accent]}
      progressBackgroundColor={colors.surface}
      {...props}
    />
  );
}
