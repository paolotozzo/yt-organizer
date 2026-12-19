import type { ViewStyle } from 'react-native';

import { useDesktopLayout } from './desktopLayout';
import { DESKTOP_READING_WIDTH } from './desktopLayoutSizes';

/**
 * Side padding that centers a screen's content at a readable width in the desktop layout,
 * instead of stretching it across a wide window. Given to a scrolling list's content (not
 * the list itself), so the scrollbar stays at the window's edge. Null on phones and TVs.
 */
export function useDesktopReadingPadding(
  maxContentWidth: number = DESKTOP_READING_WIDTH,
): ViewStyle | null {
  const { isDesktop, contentWidth } = useDesktopLayout();

  if (!isDesktop || contentWidth <= maxContentWidth) {
    return null;
  }

  return { paddingHorizontal: (contentWidth - maxContentWidth) / 2 };
}
