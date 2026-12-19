import { useWindowDimensions } from 'react-native';

import type { DesktopLayout } from './desktopLayout';
import { DESKTOP_MIN_WIDTH, DESKTOP_SIDE_MENU_WIDTH } from './desktopLayoutSizes';

export function useDesktopLayout(): DesktopLayout {
  const { width } = useWindowDimensions();

  return width < DESKTOP_MIN_WIDTH
    ? { isDesktop: false, contentWidth: 0 }
    : { isDesktop: true, contentWidth: width - DESKTOP_SIDE_MENU_WIDTH };
}
