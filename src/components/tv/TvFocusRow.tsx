import type { ReactNode } from 'react';
import { TVFocusGuideView, type StyleProp, type ViewStyle } from 'react-native';

type TvFocusRowProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityRole?: 'tablist';
};

/**
 * A horizontal row of buttons, chips or videos as one focus lane, the rule inside every TV
 * screen (the menu and screens follow the rule in MainTabsLayout.tv.tsx):
 *
 * - Left and right move along the row. Right at its end stays put; left at its start goes on to
 *   the menu, since no other row lies to the left of a full-width row.
 * - Up and down move between rows. Focus entering a row lands on the item last focused in it, or
 *   on its first item the first time, never on whatever item sits geometrically nearest.
 */
export function TvFocusRow({ children, style, accessibilityRole }: TvFocusRowProps) {
  return (
    <TVFocusGuideView autoFocus trapFocusRight style={style} accessibilityRole={accessibilityRole}>
      {children}
    </TVFocusGuideView>
  );
}
